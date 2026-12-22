import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';
import { findIimBlocks } from './iptc.ts';
import type { MetadataPayloads } from './payloads.ts';
import { MAX_XMP_LENGTH, parseXmp } from './xmp.ts';

/** Most marker segments walked before the scan. */
const MAX_SEGMENTS = 1024;

/** Most fill bytes accepted before a marker. */
const MAX_FILL = 64;

const TEM = 0x01;
const RST0 = 0xd0;
const RST7 = 0xd7;
const EOI = 0xd9;
const SOS = 0xda;
const APP1 = 0xe1;
const APP13 = 0xed;

/** Bytes read to identify a segment before its body is read. Enough for the longest header, with its GUID. */
const HEADER_PROBE = 75;

const EXIF_HEADER = latin1Bytes('Exif\0\0');
const XMP_HEADER = latin1Bytes('http://ns.adobe.com/xap/1.0/\0');
const EXTENDED_XMP_HEADER = latin1Bytes('http://ns.adobe.com/xmp/extension/\0');
const PHOTOSHOP_HEADER = latin1Bytes('Photoshop 3.0\0');

const GUID_LENGTH = 32;

/** The full length of the Extended XMP and the chunk's offset in it, 4 bytes each. */
const CHUNK_FIELDS_LENGTH = 8;

/** One segment of an Extended XMP, located but not read yet. */
interface Chunk {
  /** Where its fields start in the file. Its part of the XMP follows them. */
  readonly start: number;
  /** Length of its part. */
  readonly length: number;
}

/** What spans several segments, and can be joined only once they have all been seen. */
interface SplitMetadata {
  /** Photoshop image resources, which a large file splits at any byte. */
  readonly resources: Uint8Array[];
  /** Extended XMP by GUID. Its chunks may come in any order, even before the packet that names them. */
  readonly chunks: Map<string, Chunk[]>;
}

/**
 * Walks the marker segments up to the first scan. A segment is identified by
 * its header, and its body is read only when it is used.
 */
export async function readJpeg(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const split: SplitMetadata = { resources: [], chunks: new Map() };
  let offset = 2;

  for (let segments = 0; segments < MAX_SEGMENTS; segments++) {
    const marker = await nextMarker(file, offset);
    offset = marker.end;

    if (marker.type === SOS || marker.type === EOI) {
      if (split.resources.length > 0) payloads.iptc.push(...findIimBlocks(concatBytes(split.resources)));
      await joinExtendedXmp(file, split.chunks, payloads);
      return;
    }
    if (marker.type === TEM || (marker.type >= RST0 && marker.type <= RST7)) continue; // These carry no length.

    const [high = 0, low = 0] = await file.read(offset, 2);
    const length = high * 256 + low; // Counts its own two bytes.
    if (length < 2 || length > file.size - offset) throw new Damage('damaged_structure');

    await readSegment(file, marker.type, offset + 2, length - 2, payloads, split);
    offset += length;
  }

  throw new Damage('over_limit');
}

/** The type of the marker at `offset`, past any fill bytes, and the offset after it. */
async function nextMarker(file: BoundedReader, offset: number): Promise<{ type: number; end: number }> {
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
  if (type !== APP1 && type !== APP13) return;

  const probe = await file.read(start, Math.min(HEADER_PROBE, length));
  const readBody = async (header: Uint8Array): Promise<Uint8Array> =>
    payloads.admit(await file.read(start + header.length, length - header.length));

  if (type === APP13) {
    if (startsWith(probe, PHOTOSHOP_HEADER)) split.resources.push(await readBody(PHOTOSHOP_HEADER));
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

/** A GUID's bytes as text, one character per byte. */
function guidKey(bytes: Uint8Array): string {
  return String.fromCharCode(...bytes);
}

/**
 * Joins the Extended XMP that the first packet names. Its chunks must agree on
 * the full length and cover it without gap or overlap; nothing is allocated
 * before they do. Any other Extended XMP is ignored.
 */
async function joinExtendedXmp(
  file: BoundedReader,
  chunksByGuid: SplitMetadata['chunks'],
  payloads: MetadataPayloads,
): Promise<void> {
  const guid = namedGuid(payloads.xmp[0]);
  if (guid === null) return;

  const parts: (Chunk & { readonly offset: number })[] = [];
  let fullLength = 0;
  for (const chunk of chunksByGuid.get(guidKey(new TextEncoder().encode(guid))) ?? []) {
    const fields = new CheckedBytes(await file.read(chunk.start, CHUNK_FIELDS_LENGTH), 'damaged_xmp');
    if (parts.length === 0) fullLength = fields.u32(0);
    if (fields.u32(0) !== fullLength) throw new Damage('damaged_xmp');
    parts.push({ start: chunk.start + CHUNK_FIELDS_LENGTH, length: chunk.length, offset: fields.u32(4) });
  }
  if (parts.length === 0) throw new Damage('damaged_xmp');
  if (fullLength > MAX_XMP_LENGTH) throw new Damage('over_limit');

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
