import type { Dimensions } from '../domain/dimensions.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage, FirstDamage } from './damage.ts';
import { MAX_STORE_LENGTH } from './jumbf.ts';
import type { MetadataPayloads } from './payloads.ts';

/** Most chunks walked. */
export const MAX_CHUNKS = 16384;

/** `RIFF`, its size and `WEBP`. */
export const FILE_HEADER_LENGTH = 12;

/** A chunk's type and size, 4 bytes each. */
export const CHUNK_HEADER_LENGTH = 8;

/** Bytes of a chunk's data that hold the dimensions, whichever of the three chunks it is. */
export const DIMENSIONS_PROBE = 10;

/** After the 3 bytes that open a lossy frame, and at the start of a lossless one. */
const VP8_START_CODE = latin1Bytes('\x9d\x01\x2a');
const VP8L_SIGNATURE = latin1Bytes('\x2f');

/** What is noted over the walk of one file. */
interface Walk {
  /** Whether a C2PA store was refused: any other is then not the only one. */
  isStoreRefused: boolean;
  readonly damage: FirstDamage;
}

/**
 * The dimensions in the first chunk: those of the whole canvas in an extended
 * file, or of the one frame in a simple one. No other chunk may come first.
 */
export async function readWebpDimensions(file: BoundedReader): Promise<Dimensions | null> {
  const header = littleEndian(await file.read(FILE_HEADER_LENGTH, CHUNK_HEADER_LENGTH));
  const probe = await file.read(FILE_HEADER_LENGTH + CHUNK_HEADER_LENGTH, Math.min(DIMENSIONS_PROBE, header.u32(4)));
  switch (header.text(0, 4)) {
    case 'VP8X':
      return canvasDimensions(probe);
    case 'VP8L':
      return losslessDimensions(probe);
    case 'VP8 ':
      return lossyDimensions(probe);
    default:
      return null;
  }
}

/** From the data of a `VP8X` chunk: two numbers of 24 bits after the flags, each less by one. */
export function canvasDimensions(data: Uint8Array): Dimensions {
  return { width: 1 + uint24(data, 4), height: 1 + uint24(data, 7) };
}

/** From the start of a `VP8L` chunk: two numbers of 14 bits, each less by one. Null without its signature. */
export function losslessDimensions(data: Uint8Array): Dimensions | null {
  if (!startsWith(data, VP8L_SIGNATURE)) return null;
  const bits = littleEndian(data).u32(1);
  return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
}

/** From the start of a `VP8 ` chunk: two numbers of 14 bits, each under 2 bits of scale. Null without its start code. */
export function lossyDimensions(data: Uint8Array): Dimensions | null {
  if (!startsWith(data.subarray(3), VP8_START_CODE)) return null;
  const fields = littleEndian(data);
  return { width: fields.u16(6) & 0x3fff, height: fields.u16(8) & 0x3fff };
}

export function uint24(data: Uint8Array, offset: number): number {
  const fields = littleEndian(data);
  return fields.u16(offset) + fields.u8(offset + 2) * 0x10000;
}

/**
 * Lifts the metadata out of a WebP. A chunk over a cap spoils only itself, and
 * only a false length or too many chunks stop the walk; the first damage met
 * is thrown once everything else has been read (plugin ADR 0008).
 */
export async function readWebp(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const walk: Walk = { isStoreRefused: false, damage: new FirstDamage() };
  try {
    await walkChunks(file, payloads, walk);
  } catch (error) {
    walk.damage.note(error);
  }

  // The file has several stores, so none counts, even if only one could be kept (plugin ADR 0009).
  if (walk.isStoreRefused) payloads.c2pa.length = 0;
  walk.damage.throwIfAny();
}

/**
 * Walks the RIFF chunks. The flags that announce metadata are not trusted: a
 * chunk counts wherever it is.
 */
async function walkChunks(file: BoundedReader, payloads: MetadataPayloads, walk: Walk): Promise<void> {
  const riffLength = littleEndian(await file.read(4, 4)).u32(0); // Counts from `WEBP`.
  if (riffLength < 4 || riffLength > file.size - 8) throw new Damage('damaged_structure');

  const end = 8 + riffLength;
  let offset = FILE_HEADER_LENGTH;

  // Fewer bytes left than a chunk header are padding.
  for (let chunks = 0; offset + CHUNK_HEADER_LENGTH <= end; chunks++) {
    if (chunks === MAX_CHUNKS) throw new Damage('over_limit');

    const header = littleEndian(await file.read(offset, CHUNK_HEADER_LENGTH));
    const type = header.text(0, 4);
    const length = header.u32(4);
    const start = offset + CHUNK_HEADER_LENGTH;
    if (length > end - start) throw new Damage('damaged_structure');

    try {
      if (type === 'EXIF') payloads.exif.push(await payloads.readFrom(file, start, length));
      else if (type === 'XMP ') payloads.xmp.push(await payloads.readFrom(file, start, length));
      else if (type === 'C2PA') await readStore(file, start, length, payloads, walk);
    } catch (error) {
      walk.damage.note(error);
    }

    offset = start + length + (length % 2); // Chunks start at even offsets.
  }
}

async function readStore(
  file: BoundedReader,
  start: number,
  length: number,
  payloads: MetadataPayloads,
  walk: Walk,
): Promise<void> {
  payloads.hasC2pa = true;
  try {
    if (length > MAX_STORE_LENGTH) throw new Damage('over_limit');
    payloads.c2pa.push(await payloads.readFrom(file, start, length));
  } catch (error) {
    walk.isStoreRefused = true;
    throw error;
  }
}

export function littleEndian(bytes: Uint8Array): CheckedBytes {
  return new CheckedBytes(bytes, 'damaged_structure', true);
}
