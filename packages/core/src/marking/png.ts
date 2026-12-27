import type { BoundedReader } from '../detection/bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, startsWith } from '../detection/bytes.ts';
import { Damage } from '../detection/damage.ts';
import { inflate } from '../detection/inflate.ts';
import {
  CRC_LENGTH,
  crc32,
  HEADER_LENGTH,
  KEYWORD_PROBE,
  MAX_CHUNK_LENGTH,
  MAX_CHUNKS,
  PNG_SIGNATURE,
  textBody,
  XMP_KEYWORD,
} from '../detection/png.ts';
import type { Declaration, Part } from './mark.ts';
import { Refusal } from './refusal.ts';
import { markPacket, MAX_PACKET_LENGTH } from './xmp-packet.ts';

const XMP_TYPE = 'iTXt';
const KEYWORD = latin1Bytes(`${XMP_KEYWORD}\0`);

/** The compression flag and method, then a language tag and a translated keyword, both empty. */
const PLAIN_FIELDS = new Uint8Array(4);

/** Most bytes before the text of an XMP chunk: the keywords and the language are short. */
const MAX_FIELDS_LENGTH = 1024;

interface Chunk {
  readonly from: number;
  readonly to: number;
}

/**
 * Marks a PNG. Its one `iTXt` chunk of XMP takes the new text; without one, a
 * new chunk goes before the image data.
 */
export async function markPng(file: BoundedReader, declaration: Declaration): Promise<readonly Part[] | null> {
  const { xmp, imageAt } = await findXmp(file);
  const { fields, text } = xmp
    ? await readXmp(file, xmp)
    : { fields: concatBytes([KEYWORD, PLAIN_FIELDS]), text: new Uint8Array() };

  const packet = markPacket(text, declaration);
  if (packet === null) return null;

  const { from, to } = xmp ?? { from: imageAt, to: imageAt };
  return [{ from: 0, to: from }, chunk(concatBytes([fields, packet])), { from: to, to: file.size }];
}

/** Walks the chunks up to IEND: where the XMP one is, if any, and where the image data starts. */
async function findXmp(file: BoundedReader): Promise<{ xmp: Chunk | null; imageAt: number }> {
  let xmp: Chunk | null = null;
  let imageAt: number | null = null;
  let offset = PNG_SIGNATURE.length;

  for (let chunks = 0; chunks < MAX_CHUNKS; chunks++) {
    const header = new CheckedBytes(await file.read(offset, HEADER_LENGTH), 'damaged_structure');
    const length = header.u32(0);
    const type = header.text(4, 4);
    const start = offset + HEADER_LENGTH;
    if (type === 'caBX') throw new Refusal('c2pa');
    if (length > MAX_CHUNK_LENGTH || length > file.size - start - CRC_LENGTH || !/^[A-Za-z]{4}$/.test(type)) {
      throw new Damage('damaged_structure');
    }
    const end = start + length + CRC_LENGTH;

    if (type === XMP_TYPE && startsWith(await file.read(start, Math.min(KEYWORD_PROBE, length)), KEYWORD)) {
      if (xmp) throw new Refusal('multiple_packets');
      xmp = { from: offset, to: end };
    }
    if (type === 'IDAT') imageAt ??= offset;
    if (type === 'IEND') {
      if (imageAt === null) throw new Damage('damaged_structure');
      return { xmp, imageAt };
    }
    offset = end;
  }

  throw new Damage('over_limit');
}

/**
 * The packet of an XMP chunk, and the fields before it as they are for text that
 * is not compressed. With a wrong CRC what the packet says cannot be known: the
 * detector skips it, and written again it would look sound.
 */
async function readXmp(file: BoundedReader, { from, to }: Chunk): Promise<{ fields: Uint8Array; text: Uint8Array }> {
  const start = from + HEADER_LENGTH;
  const length = to - CRC_LENGTH - start;
  if (length > MAX_PACKET_LENGTH + MAX_FIELDS_LENGTH) throw new Refusal('too_large');

  const data = await file.read(start, length);
  const crc = new CheckedBytes(await file.read(start + length, CRC_LENGTH), 'damaged_structure').u32(0);
  if (crc32(latin1Bytes(XMP_TYPE), data) !== crc) throw new Damage('damaged_structure');

  const { body, isCompressed } = textBody(XMP_TYPE, data);
  const fields = data.slice(0, data.length - body.length);
  const [flag, method] = fields.subarray(KEYWORD.length);
  if (!isCompressed) {
    if (flag !== 0) throw new Damage('damaged_structure');
    return { fields, text: body };
  }

  if (method !== 0) throw new Damage('damaged_structure');
  const { bytes, cut, ended } = inflate(body, MAX_PACKET_LENGTH);
  if (cut) throw new Refusal('too_large');
  if (!ended) throw new Damage('damaged_structure');
  fields[KEYWORD.length] = 0;
  return { fields, text: bytes };
}

/** An XMP chunk with this data. */
function chunk(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const type = latin1Bytes(XMP_TYPE);
  return concatBytes([uint32(data.length), type, data, uint32(crc32(type, data))]);
}

function uint32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}
