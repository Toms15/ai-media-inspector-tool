import type { BoundedReader } from './bounded-reader.ts';
import { latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';
import type { MetadataPayloads } from './payloads.ts';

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

/** Bytes read to identify a segment before its body is read. */
const HEADER_PROBE = 75;

const XMP_HEADER = latin1Bytes('http://ns.adobe.com/xap/1.0/\0');

/**
 * Walks the marker segments up to the first scan. A segment is identified by
 * its header, and its body is read only when it is used.
 */
export async function readJpeg(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  let offset = 2;

  for (let segments = 0; segments < MAX_SEGMENTS; segments++) {
    const marker = await nextMarker(file, offset);
    offset = marker.end;

    if (marker.type === SOS || marker.type === EOI) return;
    if (marker.type === TEM || (marker.type >= RST0 && marker.type <= RST7)) continue; // These carry no length.

    const [high = 0, low = 0] = await file.read(offset, 2);
    const length = high * 256 + low; // Counts its own two bytes.
    if (length < 2 || length > file.size - offset) throw new Damage('damaged_structure');

    await readSegment(file, marker.type, offset + 2, length - 2, payloads);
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
): Promise<void> {
  if (type !== APP1) return;

  const probe = await file.read(start, Math.min(HEADER_PROBE, length));
  if (startsWith(probe, XMP_HEADER)) {
    const body = await file.read(start + XMP_HEADER.length, length - XMP_HEADER.length);
    payloads.xmp.push(payloads.admit(body));
  }
}
