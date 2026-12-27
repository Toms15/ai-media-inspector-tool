import type { BoundedReader } from '../detection/bounded-reader.ts';
import { concatBytes, latin1Bytes } from '../detection/bytes.ts';
import { Damage } from '../detection/damage.ts';
import { CHUNK_HEADER_LENGTH, FILE_HEADER_LENGTH, littleEndian, MAX_CHUNKS } from '../detection/webp.ts';
import type { Declaration, Part } from './mark.ts';
import { Refusal } from './refusal.ts';
import { markPacket, MAX_PACKET_LENGTH } from './xmp-packet.ts';

/** Flags in the first byte of a `VP8X` chunk. */
const ALPHA = 0x10;
const HAS_XMP = 0x04;
const ANIMATION = 0x02;

const VP8X_LENGTH = 10;

/** Bytes that give the size of an image, at the start of its data. */
const IMAGE_PROBE = 10;

/** The start of an `ANMF` chunk: the place and size of the frame, 3 bytes each, and other fields up to its data. */
const FRAME_PROBE = 12;
const FRAME_HEADER_LENGTH = 16;

/** Largest size a RIFF header may give: the specification stops at 2^32 - 10. */
const MAX_RIFF_LENGTH = 0xfffffff6;

interface Size {
  readonly width: number;
  readonly height: number;
}

interface Layout {
  /** The data of the `VP8X` chunk to write, its XMP flag set. */
  readonly vp8x: Uint8Array;
  /** Where the chunks after `VP8X` start, or all of them in a simple-format file. */
  readonly bodyAt: number;
  /** The one XMP chunk, padding included, and the length of its data. */
  readonly xmp: { readonly from: number; readonly to: number; readonly length: number } | null;
  /** Where a new XMP chunk goes: after the image data and any EXIF. */
  readonly insertAt: number;
}

/**
 * Marks a WebP. Its one `XMP ` chunk takes the new text; without one, a new
 * chunk goes after the image data and any EXIF. A simple-format file becomes an
 * extended one, with the size its own image data gives (plugin ADR 0018).
 */
export async function markWebp(file: BoundedReader, declaration: Declaration): Promise<readonly Part[] | null> {
  const { vp8x, bodyAt, xmp, insertAt } = await readLayout(file);
  if (xmp && xmp.length > MAX_PACKET_LENGTH) throw new Refusal('too_large');

  const text = xmp ? await file.read(xmp.from + CHUNK_HEADER_LENGTH, xmp.length) : new Uint8Array();
  const packet = markPacket(text, declaration);
  if (packet === null) return null;

  const { from, to } = xmp ?? { from: insertAt, to: insertAt };
  const header = concatBytes([latin1Bytes('WEBP'), chunk('VP8X', vp8x)]);
  const added = chunk('XMP ', packet);
  const length = header.length + (from - bodyAt) + added.length + (file.size - to);
  if (length > MAX_RIFF_LENGTH) throw new Refusal('too_large');

  return [
    concatBytes([latin1Bytes('RIFF'), uint32(length), header]),
    { from: bodyAt, to: from },
    added,
    { from: to, to: file.size },
  ];
}

/**
 * Walks the chunks to the end of the file and checks that they are a whole
 * image: what a `VP8X` says must agree with the image data, apart from the flags
 * for metadata, which real files get wrong.
 */
async function readLayout(file: BoundedReader): Promise<Layout> {
  const riffLength = littleEndian(await file.read(4, 4)).u32(0);
  let canvas: (Size & { readonly data: Uint8Array }) | null = null;
  let image: (Size & { readonly hasAlpha: boolean }) | null = null;
  let hasAnimation = false;
  let frames = 0;
  let xmp: Layout['xmp'] = null;
  let insertAt = 0;
  let chunks = 0;
  let offset = FILE_HEADER_LENGTH;

  for (; offset < file.size; chunks++) {
    if (chunks === MAX_CHUNKS) throw new Damage('damaged_structure');
    const header = littleEndian(await file.read(offset, CHUNK_HEADER_LENGTH));
    const type = header.text(0, 4);
    const length = header.u32(4);
    const start = offset + CHUNK_HEADER_LENGTH;
    const end = start + length + (length % 2); // Chunks start at even offsets.
    // Before the lengths: a store cut short is still C2PA.
    if (type === 'C2PA') throw new Refusal('c2pa');
    if (end > file.size) throw new Damage('damaged_structure');

    if (type === 'XMP ') {
      if (xmp) throw new Refusal('multiple_packets');
      xmp = { from: offset, to: end, length };
    } else if (type === 'VP8X') {
      if (offset !== FILE_HEADER_LENGTH || length !== VP8X_LENGTH) throw new Damage('damaged_structure');
      const data = await file.read(start, length);
      canvas = { width: 1 + uint24(data, 4), height: 1 + uint24(data, 7), data };
    } else if (type === 'VP8 ' || type === 'VP8L') {
      if (image) throw new Damage('damaged_structure');
      const data = await file.read(start, Math.min(length, IMAGE_PROBE));
      image = type === 'VP8L' ? losslessImage(data) : lossyImage(data);
      insertAt = end;
    } else if (type === 'ANIM') {
      hasAnimation = true;
    } else if (type === 'ANMF') {
      if (length < FRAME_HEADER_LENGTH || !canvas || !isInside(await file.read(start, FRAME_PROBE), canvas)) {
        throw new Damage('damaged_structure');
      }
      frames++;
      insertAt = end;
    } else if (type === 'EXIF') {
      insertAt = end;
    }
    offset = end;
  }

  // Cut short, or with bytes after the RIFF.
  if (riffLength !== file.size - 8) throw new Damage('damaged_structure');
  // The detector must get to the chunks added too.
  if (chunks + (xmp ? 0 : 1) + (canvas ? 0 : 1) > MAX_CHUNKS) throw new Damage('damaged_structure');

  if (!canvas) {
    // The simple format: the image and nothing else.
    if (!image || chunks !== 1) throw new Damage('damaged_structure');
    const flags = HAS_XMP | (image.hasAlpha ? ALPHA : 0);
    const size = [uint32(image.width - 1).subarray(0, 3), uint32(image.height - 1).subarray(0, 3)];
    return { vp8x: concatBytes([Uint8Array.of(flags, 0, 0, 0), ...size]), bodyAt: FILE_HEADER_LENGTH, xmp, insertAt };
  }

  const vp8x = canvas.data.slice();
  const [flags = 0] = vp8x;
  const isWhole =
    flags & ANIMATION
      ? hasAnimation && frames > 0 && !image
      : !hasAnimation && frames === 0 && image?.width === canvas.width && image.height === canvas.height;
  if (!isWhole) throw new Damage('damaged_structure');
  vp8x[0] = flags | HAS_XMP;
  return { vp8x, bodyAt: FILE_HEADER_LENGTH + CHUNK_HEADER_LENGTH + VP8X_LENGTH, xmp, insertAt };
}

/** Whether a frame is inside the canvas. Its place is in units of two pixels, its size is less one. */
function isInside(frame: Uint8Array, { width, height }: Size): boolean {
  return (
    2 * uint24(frame, 0) + 1 + uint24(frame, 6) <= width && 2 * uint24(frame, 3) + 1 + uint24(frame, 9) <= height
  );
}

/** From the start of a `VP8L` chunk: a signature byte, 14 bits each of width and height less one, 1 of alpha, 3 of version. */
function losslessImage(data: Uint8Array): Size & { hasAlpha: boolean } {
  const fields = littleEndian(data);
  const bits = fields.u32(1);
  if (fields.u8(0) !== 0x2f || bits >>> 29 !== 0) throw new Damage('damaged_structure');
  return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff), hasAlpha: ((bits >>> 28) & 1) === 1 };
}

/**
 * From the start of a `VP8 ` chunk: 3 bytes whose lowest bit is 0 in a key
 * frame, the start code, then width and height, 14 bits each with 2 of scaling.
 * Transparency is in another chunk, which only the extended format has.
 */
function lossyImage(data: Uint8Array): Size & { hasAlpha: boolean } {
  const fields = littleEndian(data);
  const width = fields.u16(6) & 0x3fff;
  const height = fields.u16(8) & 0x3fff;
  const isKeyFrame = (fields.u8(0) & 1) === 0 && fields.text(3, 3) === '\x9d\x01\x2a';
  if (!isKeyFrame || width === 0 || height === 0) throw new Damage('damaged_structure');
  return { width, height, hasAlpha: false };
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  return concatBytes([latin1Bytes(type), uint32(data.length), data, new Uint8Array(data.length % 2)]);
}

function uint24(bytes: Uint8Array, offset: number): number {
  const fields = littleEndian(bytes);
  return fields.u16(offset) + fields.u8(offset + 2) * 0x10000;
}

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}
