import type { BoundedReader } from '../detection/bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, startsWith } from '../detection/bytes.ts';
import { Damage } from '../detection/damage.ts';
import {
  APP0,
  APP1,
  APP11,
  EOI,
  EXTENDED_XMP_HEADER,
  MAX_SEGMENTS,
  nextMarker,
  RST0,
  RST7,
  SOS,
  TEM,
  XMP_HEADER,
} from '../detection/jpeg.ts';
import type { Writer } from './mark.ts';
import { Refusal } from './refusal.ts';
import { packetWriter } from './xmp-packet.ts';

const SOI = 0xd8;

/** Largest payload of a segment: its length has two bytes and counts them. */
const MAX_PAYLOAD_LENGTH = 65_533;

/** The marker of a segment and its length, 2 bytes each. */
const SEGMENT_HEADER_LENGTH = 4;

/** How the content of a JUMBF segment starts: C2PA is kept in these. */
const JUMBF_HEADER = latin1Bytes('JP');

/** The segment with the index of the other pictures in the file, and how its content starts (CIPA DC-007). */
const APP2 = 0xe2;
const PICTURE_INDEX_HEADER = latin1Bytes('MPF\0');

/**
 * The writer of a JPEG. Its one XMP segment takes the new text; without one, a new
 * segment goes after the leading APP0 and Exif ones, which readers expect first.
 *
 * An index of other pictures gives their offsets from its own place. A new
 * segment is always before any index, so all of it moves together. An XMP
 * segment that grows after the index would move the pictures alone.
 */
export async function jpegWriter(file: BoundedReader): Promise<Writer> {
  const { xmp, insertAt, isIndexBeforeXmp } = await findXmp(file);
  const { from, to } = xmp ?? { from: insertAt, to: insertAt };
  const contentAt = from + SEGMENT_HEADER_LENGTH + XMP_HEADER.length;

  const writePacket = await packetWriter(xmp ? await file.read(contentAt, to - contentAt) : new Uint8Array());
  return (declaration) => {
    const packet = writePacket(declaration);
    if (packet === null) return null;
    if (isIndexBeforeXmp) throw new Refusal('picture_index');
    const length = XMP_HEADER.length + packet.length;
    if (length > MAX_PAYLOAD_LENGTH) throw new Refusal('too_large');

    const header = Uint8Array.of(0xff, APP1, (length + 2) >> 8, (length + 2) & 0xff);
    return [{ from: 0, to: from }, concatBytes([header, XMP_HEADER, packet]), { from: to, to: file.size }];
  };
}

interface XmpPlace {
  readonly xmp: { readonly from: number; readonly to: number } | null;
  /** Where a new segment would go. */
  readonly insertAt: number;
  readonly isIndexBeforeXmp: boolean;
}

/** Walks the segments up to the first scan, to find where the XMP is or would go. */
async function findXmp(file: BoundedReader): Promise<XmpPlace> {
  let xmp: XmpPlace['xmp'] = null;
  let hasIndex = false;
  let isIndexBeforeXmp = false;
  let offset = 2;
  let insertAt = offset;
  let isLeading = true;

  for (let segments = 0; segments < MAX_SEGMENTS; segments++) {
    const { type, end: lengthAt } = await nextMarker(file, offset);
    if (type === SOS) return { xmp, insertAt, isIndexBeforeXmp };
    if (type === SOI || type === EOI) throw new Damage('damaged_structure');
    if (type === TEM || (type >= RST0 && type <= RST7)) {
      // These carry no length.
      offset = lengthAt;
      isLeading = false;
      continue;
    }

    const length = new CheckedBytes(await file.read(lengthAt, 2), 'damaged_structure').u16(0);
    const end = lengthAt + length;
    if (length < 2) throw new Damage('damaged_structure');
    // Looked at before the end is checked: a store cut short is still C2PA.
    const available = Math.max(0, Math.min(length, file.size - lengthAt) - 2);
    const content = await file.read(lengthAt + 2, Math.min(available, EXTENDED_XMP_HEADER.length));
    if (type === APP11 && startsWith(content, JUMBF_HEADER)) throw new Refusal('c2pa');
    if (end > file.size) throw new Damage('damaged_structure');

    if (type === APP1 && startsWith(content, EXTENDED_XMP_HEADER)) throw new Refusal('extended_xmp');
    if (type === APP1 && startsWith(content, XMP_HEADER)) {
      if (xmp) throw new Refusal('multiple_packets');
      xmp = { from: lengthAt - 2, to: end };
      isIndexBeforeXmp = hasIndex;
    }
    if (type === APP2 && startsWith(content, PICTURE_INDEX_HEADER)) hasIndex = true;

    isLeading &&= type === APP0 || type === APP1;
    if (isLeading) insertAt = end;
    offset = end;
  }

  throw new Damage('over_limit');
}
