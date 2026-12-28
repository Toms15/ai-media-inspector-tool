import type { BoundedReader } from '../detection/bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, latin1Text } from '../detection/bytes.ts';
import { Damage } from '../detection/damage.ts';
import { MAX_FIELD_LENGTH } from '../detection/generation-parameters.ts';
import { inflate } from '../detection/inflate.ts';
import {
  CRC_LENGTH,
  crc32,
  FIELD_PROBE,
  HEADER_LENGTH,
  isTextChunk,
  KEYWORD_PROBE,
  MAX_CHUNK_LENGTH,
  MAX_CHUNKS,
  PNG_SIGNATURE,
  textBody,
  type TextChunkType,
  XMP_KEYWORD,
  XMP_PROFILE_KEYWORD,
} from '../detection/png.ts';
import { decodeRawProfile, MAX_HEADER_LENGTH, maxRawProfileText, readRawProfileHeader } from '../detection/raw-profile.ts';
import type { Writer } from './mark.ts';
import { Refusal } from './refusal.ts';
import { joinValues, MAX_PACKET_LENGTH, NO_VALUES, packetValues, packetWriter, plainValue, type Property, type Values } from './xmp-packet.ts';

const XMP_TYPE = 'iTXt';
const KEYWORD = latin1Bytes(`${XMP_KEYWORD}\0`);

/** The two properties by the keyword of a chunk of their own, matched exactly, as the detector does. */
const PROPERTY_KEYWORDS: ReadonlyMap<string, Property> = new Map([
  ['Iptc4xmpExt:DigitalSourceType', 'DigitalSourceType'],
  ['Iptc4xmpExt:AISystemUsed', 'AISystemUsed'],
]);

/** The compression flag and method, then a language tag and a translated keyword, both empty. */
const PLAIN_FIELDS = new Uint8Array(4);

/** Most bytes before the text of an XMP chunk: the keywords and the language are short. */
const MAX_FIELDS_LENGTH = 1024;

/** Most chunks of the two properties, together: as many as the detector reads. ImageMagick writes one of each. */
const MAX_PROPERTY_CHUNKS = 32;

interface Chunk {
  readonly from: number;
  readonly to: number;
}

interface TextChunk extends Chunk {
  readonly type: TextChunkType;
}

/** Where a PNG has what Marker writing needs. */
interface Places {
  /** The one packet that is written: the `iTXt` chunk of XMP. */
  readonly xmp: Chunk | null;
  /** The packets that are only read, by keyword: ImageMagick's profile, and XMP in a `tEXt` or `zTXt` chunk. */
  readonly otherPackets: ReadonlyMap<string, TextChunk>;
  /** The chunks ImageMagick copies the two properties to. */
  readonly properties: readonly (TextChunk & { readonly property: Property })[];
  /** Where the image data starts. */
  readonly imageAt: number;
}

/**
 * The writer of a PNG. Its one `iTXt` chunk of XMP takes the new text; without one, a
 * new chunk goes before the image data. The other places where the detector
 * reads the two properties count as much, and stay as they are.
 */
export async function pngWriter(file: BoundedReader): Promise<Writer> {
  const { xmp, otherPackets, properties, imageAt } = await findPlaces(file);
  const { fields, text } = xmp
    ? await readXmp(file, xmp)
    : { fields: concatBytes([KEYWORD, PLAIN_FIELDS]), text: new Uint8Array() };

  const elsewhere: Values[] = [];
  for (const [keyword, place] of otherPackets) {
    elsewhere.push(await packetValues(await readOtherPacket(file, place, keyword === XMP_PROFILE_KEYWORD)));
  }
  for (const { property, ...place } of properties) {
    const value = plainValue(await readProperty(file, place));
    if (value !== '') elsewhere.push({ ...NO_VALUES, [property]: [value] });
  }

  const writePacket = await packetWriter(text, joinValues(elsewhere));
  const { from, to } = xmp ?? { from: imageAt, to: imageAt };
  return (declaration) => {
    const packet = writePacket(declaration);
    return packet && [{ from: 0, to: from }, chunk(concatBytes([fields, packet])), { from: to, to: file.size }];
  };
}

/** Walks the chunks up to IEND. */
async function findPlaces(file: BoundedReader): Promise<Places> {
  let xmp: Chunk | null = null;
  const otherPackets = new Map<string, TextChunk>();
  const properties: (TextChunk & { property: Property })[] = [];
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

    if (isTextChunk(type)) {
      const place = { type, from: offset, to: end };
      const keyword = keywordOf(await file.read(start, Math.min(KEYWORD_PROBE, length)));
      const property = PROPERTY_KEYWORDS.get(keyword);
      if (keyword === XMP_KEYWORD && type === XMP_TYPE) {
        if (xmp) throw new Refusal('multiple_packets');
        xmp = place;
      } else if (keyword === XMP_KEYWORD || keyword === XMP_PROFILE_KEYWORD) {
        if (otherPackets.has(keyword)) throw new Refusal('multiple_packets');
        otherPackets.set(keyword, place);
      } else if (property) {
        if (properties.length === MAX_PROPERTY_CHUNKS) throw new Refusal('too_large');
        properties.push({ ...place, property });
      }
    }
    if (type === 'IDAT') imageAt ??= offset;
    if (type === 'IEND') {
      if (imageAt === null) throw new Damage('damaged_structure');
      return { xmp, otherPackets, properties, imageAt };
    }
    offset = end;
  }

  throw new Damage('over_limit');
}

/** The keyword at the start of a text chunk's data, or nothing when it does not end, as in no valid chunk. */
function keywordOf(probe: Uint8Array): string {
  return latin1Text(probe.subarray(0, Math.max(probe.indexOf(0), 0)));
}

/** The packet of the `iTXt` chunk of XMP, and the fields before it as they are for text that is not compressed. */
async function readXmp(file: BoundedReader, place: Chunk): Promise<{ fields: Uint8Array; text: Uint8Array }> {
  const data = await readData(file, { ...place, type: XMP_TYPE }, MAX_PACKET_LENGTH + MAX_FIELDS_LENGTH);
  const { body, isCompressed } = textBody(XMP_TYPE, data);
  const fields = data.slice(0, data.length - body.length);
  const [flag, method] = fields.subarray(KEYWORD.length);
  if (!isCompressed) {
    if (flag !== 0) throw new Damage('damaged_structure');
    return { fields, text: body };
  }

  if (method !== 0) throw new Damage('damaged_structure');
  const text = wholeText(body, isCompressed, MAX_PACKET_LENGTH);
  fields[KEYWORD.length] = 0;
  return { fields, text };
}

/** A packet that is only read: the one in ImageMagick's profile, or one that is the text of the chunk. */
async function readOtherPacket(file: BoundedReader, place: TextChunk, isProfile: boolean): Promise<Uint8Array> {
  const data = await readData(file, place, maxRawProfileText(MAX_PACKET_LENGTH) + KEYWORD_PROBE);
  const { body, isCompressed } = textBody(place.type, data);
  if (!isProfile) return wholeText(body, isCompressed, MAX_PACKET_LENGTH);

  const header = readRawProfileHeader(isCompressed ? inflate(body, MAX_HEADER_LENGTH).bytes : body);
  if (header.length > MAX_PACKET_LENGTH) throw new Refusal('too_large');
  const { bytes, ended } = isCompressed ? inflate(body, header.maxTextLength) : { bytes: body, ended: true };
  if (!ended) throw new Damage('damaged_structure');
  return decodeRawProfile(bytes, header);
}

async function readProperty(file: BoundedReader, place: TextChunk): Promise<Uint8Array> {
  const { body, isCompressed } = textBody(place.type, await readData(file, place, FIELD_PROBE));
  return wholeText(body, isCompressed, MAX_FIELD_LENGTH);
}

/**
 * The data of a chunk that may declare a value. With a wrong CRC what it says
 * cannot be known: the detector skips it, but here it could contradict what is
 * written, and a packet written again would look sound.
 */
async function readData(file: BoundedReader, { type, from, to }: TextChunk, max: number): Promise<Uint8Array> {
  const start = from + HEADER_LENGTH;
  const length = to - CRC_LENGTH - start;
  if (length > max) throw new Refusal('too_large');

  const data = await file.read(start, length);
  const crc = new CheckedBytes(await file.read(start + length, CRC_LENGTH), 'damaged_structure').u32(0);
  if (crc32(latin1Bytes(type), data) !== crc) throw new Damage('damaged_structure');
  return data;
}

/** The text of a chunk, inflated if need be. One that is cut short is Damage, and one over `max` a Refusal: what is past it may be a value. */
function wholeText(body: Uint8Array, isCompressed: boolean, max: number): Uint8Array {
  const { bytes, cut, ended } = isCompressed ? inflate(body, max) : { bytes: body, cut: body.length > max, ended: true };
  if (cut) throw new Refusal('too_large');
  if (!ended) throw new Damage('damaged_structure');
  return bytes;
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
