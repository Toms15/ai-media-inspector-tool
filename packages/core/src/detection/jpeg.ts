import type { Dimensions } from '../domain/dimensions.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage, FirstDamage } from './damage.ts';
import { findIimBlocks } from './iptc.ts';
import { MAX_STORE_LENGTH, STORE_UUID } from './jumbf.ts';
import type { MetadataPayloads } from './payloads.ts';
import { MAX_XMP_LENGTH, parseXmp } from './xmp.ts';

/** Most marker segments walked before the scan. */
export const MAX_SEGMENTS = 1024;

/** Most fill bytes accepted before a marker. */
const MAX_FILL = 64;

export const TEM = 0x01;
/** The frame headers go from here to SOF15, but for three other markers among them: DHT, JPG and DAC. */
const SOF0 = 0xc0;
const DHT = 0xc4;
const JPG = 0xc8;
const DAC = 0xcc;
const SOF15 = 0xcf;
export const RST0 = 0xd0;
export const RST7 = 0xd7;
export const EOI = 0xd9;
export const SOS = 0xda;
const DQT = 0xdb;
const DRI = 0xdd;
export const APP0 = 0xe0;
export const APP1 = 0xe1;
export const APP11 = 0xeb;
const APP13 = 0xed;
const APP15 = 0xef;
const COM = 0xfe;

/** Bytes read to identify a segment before its body is read. Enough for the longest header, with its GUID. */
const HEADER_PROBE = 75;

const EXIF_HEADER = latin1Bytes('Exif\0\0');
export const XMP_HEADER = latin1Bytes('http://ns.adobe.com/xap/1.0/\0');
export const EXTENDED_XMP_HEADER = latin1Bytes('http://ns.adobe.com/xmp/extension/\0');
const PHOTOSHOP_HEADER = latin1Bytes('Photoshop 3.0\0');

/** The type of a description box, and the label in that of a C2PA manifest store. */
const DESCRIPTION_TYPE = latin1Bytes('jumd');
const STORE_LABEL = latin1Bytes('c2pa\0');

const GUID_LENGTH = 32;

/** The full length of the Extended XMP and the chunk's offset in it, 4 bytes each. */
const CHUNK_FIELDS_LENGTH = 8;

/** Before the box in a JUMBF segment: `JP`, the number of the box, and that of the segment. */
const JUMBF_FIELDS_LENGTH = 8;

/** The length and type of the box, repeated in every segment. */
const BOX_HEADER_LENGTH = 8;

/** One segment of a JUMBF box, located but not read yet. */
interface JumbfPart {
  /** Its place among the segments of the box, from 1. */
  readonly sequence: number;
  /** The length it gives for the whole box. */
  readonly boxLength: number;
  readonly start: number;
  readonly length: number;
}

/** A JUMBF box split over APP11 segments. */
interface JumbfBox {
  /** Whether its first segment starts a C2PA manifest store: APP11 has other uses. */
  isStore: boolean;
  readonly parts: JumbfPart[];
}

/** One segment of an Extended XMP, located but not read yet. */
interface Chunk {
  /** Where its fields start in the file. Its part of the XMP follows them. */
  readonly start: number;
  /** Length of its part. */
  readonly length: number;
}

/** What spans several segments, and can be joined only once they have all been seen. */
interface SplitMetadata {
  /**
   * Photoshop image resources, which a large file splits at any byte. Null once
   * a segment of them was refused: the others cannot be joined without it.
   */
  resources: Uint8Array[] | null;
  /** Extended XMP by GUID. Its chunks may come in any order, even before the packet that names them. */
  readonly chunks: Map<string, Chunk[]>;
  /** JUMBF boxes by their number. */
  readonly boxes: Map<number, JumbfBox>;
}

/**
 * Lifts the metadata out of a JPEG, in steps that each spoil only themselves:
 * what was located before damage stopped the walk is still joined, and one
 * damaged join does not stop the others. In the walk, damage inside a segment
 * spoils only its container. The first damage met is thrown once every step
 * has run (plugin ADR 0008).
 */
export async function readJpeg(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const split: SplitMetadata = { resources: [], chunks: new Map(), boxes: new Map() };
  const damage = new FirstDamage();

  for (const step of [walkSegments, joinStore, joinIptc, joinExtendedXmp]) {
    try {
      await step(file, payloads, split, damage);
    } catch (error) {
      damage.note(error);
    }
  }
  damage.throwIfAny();
}

/**
 * Walks the marker segments up to the first scan. A segment is identified by
 * its header, and its body is read only when it is used. Only a damaged
 * segment structure stops the walk.
 */
async function walkSegments(
  file: BoundedReader,
  payloads: MetadataPayloads,
  split: SplitMetadata,
  damage: FirstDamage,
): Promise<void> {
  let offset = 2;

  for (let segments = 0; segments < MAX_SEGMENTS; segments++) {
    const marker = await nextMarker(file, offset);
    offset = marker.end;

    if (marker.type === SOS || marker.type === EOI) return;
    if (marker.type === TEM || (marker.type >= RST0 && marker.type <= RST7)) continue; // These carry no length.

    const [high = 0, low = 0] = await file.read(offset, 2);
    const length = high * 256 + low; // Counts its own two bytes.
    const available = file.size - offset;
    if (length < 2 || length > available) {
      if (marker.type === APP11 && length > 2) {
        // A store cut inside this segment is still an embedded one (plugin ADR 0010).
        const probe = await file.read(offset + 2, Math.min(HEADER_PROBE, available - 2));
        locateJumbf(probe, offset + 2, length - 2, split.boxes);
      }
      throw new Damage('damaged_structure');
    }

    try {
      await readSegment(file, marker.type, offset + 2, length - 2, payloads, split);
    } catch (error) {
      damage.note(error);
    }
    offset += length;
  }

  throw new Damage('over_limit');
}

/**
 * The dimensions in the frame header, read by walking every segment up to the
 * first scan. Null for a second frame header, or for a marker that has no place
 * there: browsers do not agree on whether bytes are to be skipped after it, so
 * one of them could find another frame than ours, with other dimensions.
 */
export async function readJpegDimensions(file: BoundedReader): Promise<Dimensions | null> {
  let dimensions: Dimensions | null = null;
  let offset = 2;
  for (let segments = 0; segments < MAX_SEGMENTS; segments++) {
    const { type, end } = await nextMarker(file, offset);
    offset = end;
    if (type === SOS) return dimensions;
    const isFrame = type >= SOF0 && type <= SOF15 && type !== DHT && type !== JPG && type !== DAC;
    if (!isFrame && !isBeforeScan(type)) return null;

    const length = segmentBytes(await file.read(offset, 2)).u16(0);
    if (length < 2) throw new Damage('damaged_structure');
    if (isFrame) {
      if (dimensions) return null;
      // After the length and the bits of a sample. A height of 0 is given only after the scan: not found, for us.
      const frame = segmentBytes(await file.read(offset, Math.min(7, length)));
      dimensions = { height: frame.u16(3), width: frame.u16(5) };
    }
    offset += length;
  }
  throw new Damage('over_limit');
}

/** Whether a marker is one of those, besides the frame headers, that a JPEG may have before a scan: tables, APP0 to APP15 and comments. */
function isBeforeScan(type: number): boolean {
  return type === DHT || type === DAC || type === DQT || type === DRI || (type >= APP0 && type <= APP15) || type === COM;
}

function segmentBytes(bytes: Uint8Array): CheckedBytes {
  return new CheckedBytes(bytes, 'damaged_structure');
}

/** The type of the marker at `offset`, past any fill bytes, and the offset after it. */
export async function nextMarker(file: BoundedReader, offset: number): Promise<{ type: number; end: number }> {
  const [first] = await file.read(offset, 1);
  if (first !== 0xff) throw new Damage('damaged_structure');

  for (let position = offset + 1; position <= offset + MAX_FILL; position++) {
    const [type = 0xff] = await file.read(position, 1);
    if (type !== 0xff) return { type, end: position + 1 };
  }

  throw new Damage('damaged_structure');
}

async function readSegment(
  file: BoundedReader,
  type: number,
  start: number,
  length: number,
  payloads: MetadataPayloads,
  split: SplitMetadata,
): Promise<void> {
  if (type === COM) {
    // A segment is always shorter than the longest free text read.
    if (payloads.admitFreeText('jpeg_comment', 'Comment')) {
      payloads.freeTexts.push({ container: 'jpeg_comment', field: 'Comment', text: await file.read(start, length) });
    }
    return;
  }
  if (type !== APP1 && type !== APP11 && type !== APP13) return;

  const probe = await file.read(start, Math.min(HEADER_PROBE, length));
  const readBody = (header: Uint8Array): Promise<Uint8Array> =>
    payloads.readFrom(file, start + header.length, length - header.length);

  if (type === APP11) {
    locateJumbf(probe, start, length, split.boxes);
  } else if (type === APP13) {
    if (!split.resources || !startsWith(probe, PHOTOSHOP_HEADER)) return;
    try {
      split.resources.push(await readBody(PHOTOSHOP_HEADER));
    } catch (error) {
      split.resources = null;
      throw error;
    }
  } else if (startsWith(probe, EXIF_HEADER)) {
    payloads.exif.push(await readBody(EXIF_HEADER));
  } else if (startsWith(probe, XMP_HEADER)) {
    payloads.xmp.push(await readBody(XMP_HEADER));
  } else if (startsWith(probe, EXTENDED_XMP_HEADER)) {
    const fields = EXTENDED_XMP_HEADER.length + GUID_LENGTH;
    if (length < fields + CHUNK_FIELDS_LENGTH) return;
    const guid = guidKey(probe.subarray(EXTENDED_XMP_HEADER.length, fields));
    const chunks = split.chunks.get(guid) ?? [];
    chunks.push({ start: start + fields, length: length - fields - CHUNK_FIELDS_LENGTH });
    split.chunks.set(guid, chunks);
  }
}

/**
 * Notes where a JUMBF segment's part of its box is. The box header is repeated
 * in every segment, and belongs to the box only in the first one. `length` is
 * the one the segment gives, which can go past the end of the file.
 */
function locateJumbf(probe: Uint8Array, start: number, length: number, boxes: SplitMetadata['boxes']): void {
  const bytes = new CheckedBytes(probe, 'damaged_c2pa');
  const headers = JUMBF_FIELDS_LENGTH + BOX_HEADER_LENGTH;
  if (probe.length < headers || bytes.text(0, 2) !== 'JP' || bytes.text(12, 4) !== 'jumb') return;

  const number = bytes.u16(2);
  const sequence = bytes.u32(4);
  const boxLength = bytes.u32(JUMBF_FIELDS_LENGTH);
  const box = boxes.get(number) ?? { isStore: false, parts: [] };
  boxes.set(number, box);

  if (sequence === 1) box.isStore = startsStore(probe.subarray(boxLength === 1 ? headers + 8 : headers));
  const skipped = sequence === 1 ? JUMBF_FIELDS_LENGTH : headers;
  box.parts.push({ sequence, boxLength, start: start + skipped, length: length - skipped });
}

/** Whether the content of a JUMBF box starts with the description box of a C2PA manifest store. */
function startsStore(content: Uint8Array): boolean {
  return (
    startsWith(content.subarray(4), DESCRIPTION_TYPE) &&
    startsWith(content.subarray(8), STORE_UUID) &&
    // After the toggles, 1 byte.
    startsWith(content.subarray(8 + STORE_UUID.length + 1), STORE_LABEL)
  );
}

/**
 * Joins the segments of the C2PA manifest store. They must be numbered from 1
 * without gap or repeat, agree on the length of the box, and add up to it.
 */
async function joinStore(file: BoundedReader, payloads: MetadataPayloads, { boxes }: SplitMetadata): Promise<void> {
  const [store, ...others] = [...boxes.values()].filter(({ isStore }) => isStore);
  if (!store) return;
  payloads.hasC2pa = true;
  if (others.length > 0) throw new Damage('several_c2pa_stores');

  const parts = store.parts.toSorted((a, b) => a.sequence - b.sequence);
  const boxLength = parts[0]?.boxLength ?? 0;
  if (boxLength > MAX_STORE_LENGTH) throw new Damage('over_limit');
  // Also a 64-bit length, written as 1: how segments repeat it is not settled.
  const isWhole =
    parts.every((part, index) => part.sequence === index + 1 && part.boxLength === boxLength) &&
    parts.reduce((length, part) => length + part.length, 0) === boxLength;
  if (!isWhole) throw new Damage('damaged_c2pa');

  const joined: Uint8Array[] = [];
  for (const { start, length } of parts) joined.push(await file.read(start, length));
  payloads.c2pa.push(payloads.admit(concatBytes(joined)));
}

/** Joins the image resources before they are split into IIM blocks. When a segment of them was refused there are none. */
function joinIptc(_file: BoundedReader, payloads: MetadataPayloads, { resources }: SplitMetadata): void {
  if (resources) payloads.iptc.push(...findIimBlocks(concatBytes(resources)));
}

/** A GUID's bytes as text, one character per byte. */
function guidKey(bytes: Uint8Array): string {
  return String.fromCharCode(...bytes);
}

/**
 * Joins the Extended XMP that the first packet names. Its chunks must agree on
 * the full length and cover it without gap or overlap; nothing is allocated
 * before they do. Any other Extended XMP is ignored.
 */
async function joinExtendedXmp(file: BoundedReader, payloads: MetadataPayloads, split: SplitMetadata): Promise<void> {
  const guid = namedGuid(payloads.xmp[0]);
  if (guid === null) return;

  const parts: (Chunk & { readonly offset: number })[] = [];
  let fullLength = 0;
  for (const chunk of split.chunks.get(guidKey(new TextEncoder().encode(guid))) ?? []) {
    const fields = new CheckedBytes(await file.read(chunk.start, CHUNK_FIELDS_LENGTH), 'damaged_xmp');
    if (parts.length === 0) fullLength = fields.u32(0);
    if (fullLength > MAX_XMP_LENGTH) throw new Damage('over_limit');
    if (fields.u32(0) !== fullLength) throw new Damage('damaged_xmp');
    parts.push({ start: chunk.start + CHUNK_FIELDS_LENGTH, length: chunk.length, offset: fields.u32(4) });
  }
  if (parts.length === 0) throw new Damage('damaged_xmp');

  parts.sort((a, b) => a.offset - b.offset);
  let end = 0;
  for (const [index, part] of parts.entries()) {
    if (part.offset !== end || part.offset === parts[index - 1]?.offset) throw new Damage('damaged_xmp');
    end += part.length;
  }
  if (end !== fullLength) throw new Damage('damaged_xmp');

  const packet = new Uint8Array(fullLength);
  for (const { start, length, offset } of parts) packet.set(await file.read(start, length), offset);
  payloads.extendedXmp = { guid, packet: payloads.admit(packet) };
}

/** The GUID a packet names. A damaged packet names none here: the detector finds the damage when it parses it. */
function namedGuid(packet: Uint8Array | undefined): string | null {
  if (!packet) return null;
  try {
    return parseXmp(packet).extendedGuids[0] ?? null;
  } catch (error) {
    if (error instanceof Damage) return null;
    throw error;
  }
}
