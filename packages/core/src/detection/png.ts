import type { Dimensions } from '../domain/dimensions.ts';
import { readPngLabel } from './aigc-label.ts';
import { type BoundedReader, MAX_READ_LENGTH } from './bounded-reader.ts';
import { CheckedBytes, latin1Bytes } from './bytes.ts';
import { Damage, FirstDamage } from './damage.ts';
import { isNovelAiSettings, isParametersHead, isParametersKeyword, MAX_FIELD_LENGTH } from './generation-parameters.ts';
import { InflateBudget } from './inflate-budget.ts';
import { inflate } from './inflate.ts';
import { findProfileBlocks } from './iptc.ts';
import { MAX_STORE_LENGTH } from './jumbf.ts';
import { MAX_TOTAL_LENGTH, type MetadataPayloads } from './payloads.ts';
import { PNG_PROPERTIES } from './png-properties.ts';
import { decodeRawProfile, MAX_HEADER_LENGTH, maxRawProfileText, readRawProfileHeader } from './raw-profile.ts';
import { MAX_XMP_LENGTH } from './xmp.ts';

export const PNG_SIGNATURE = latin1Bytes('\x89PNG\r\n\x1a\n');

/** Most chunks walked. A large image splits its data into many. */
export const MAX_CHUNKS = 100_000;

/** Largest chunk length the PNG specification allows. */
export const MAX_CHUNK_LENGTH = 0x7fffffff;

/** The length and the type before a chunk's data. */
export const HEADER_LENGTH = 8;
export const CRC_LENGTH = 4;

/** The length of the data of `IHDR`, always the first chunk. */
const IHDR_LENGTH = 13;

/** Largest `eXIf` chunk read, in bytes. */
const MAX_EXIF_LENGTH = 1024 * 1024;

/** Largest `Software` text, compressed or not, in bytes. */
const MAX_SOFTWARE_LENGTH = 64 * 1024;

/** Bytes read to find a text chunk's keyword: at most 79 characters and its NUL. */
export const KEYWORD_PROBE = 80;

export const XMP_KEYWORD = 'XML:com.adobe.xmp';
export const XMP_PROFILE_KEYWORD = 'Raw profile type xmp';
const SOFTWARE_KEYWORD = 'Software';
/** A general keyword, which NovelAI writes its settings under. */
const COMMENT_KEYWORD = 'Comment';
/** The AIGC label's own keyword. */
const AIGC_KEYWORD = 'AIGC';

/** The names of the free-text fields by their keyword in lower case: tools write it in any. */
const FREE_TEXT_FIELDS: ReadonlyMap<string, string> = new Map(
  ['Title', 'Description', COMMENT_KEYWORD].map((field) => [field.toLowerCase(), field]),
);

/** Bytes of generation parameters inflated to recognise them: never the whole prompt. */
const PARAMETERS_HEAD = 64;

/** Bytes read after the keyword of generation parameters, enough to inflate their head. */
const PARAMETERS_PROBE = 1024;

/**
 * Most compressed chunks of generation parameters inflated in one file. A few
 * hundred bytes inflate to about 260 KB before their head can be checked.
 */
const MAX_COMPRESSED_PARAMETERS = 32;

/** Most bytes read of a general text chunk, an XMP property or an AIGC label: enough to inflate the cap from data that barely compresses. */
export const FIELD_PROBE = 2 * MAX_FIELD_LENGTH + KEYWORD_PROBE;

/**
 * Keywords of the ImageMagick raw profiles read, and the most bytes each may
 * hold once decoded. Only the file's total bounds an IPTC one.
 */
const RAW_PROFILES: ReadonlyMap<string, { readonly kind: 'xmp' | 'exif' | 'iptc'; readonly max: number }> = new Map([
  [XMP_PROFILE_KEYWORD, { kind: 'xmp', max: MAX_XMP_LENGTH }],
  ['Raw profile type exif', { kind: 'exif', max: MAX_EXIF_LENGTH }],
  ['Raw profile type iptc', { kind: 'iptc', max: MAX_TOTAL_LENGTH }],
  ['Raw profile type 8bim', { kind: 'iptc', max: MAX_TOTAL_LENGTH }],
]);

const TEXT_CHUNKS = ['tEXt', 'zTXt', 'iTXt'] as const;
export type TextChunkType = (typeof TEXT_CHUNKS)[number];

interface Chunk<Type extends string = string> {
  readonly type: Type;
  /** Where its data starts in the file. */
  readonly start: number;
  /** Length of its data. */
  readonly length: number;
}

/** What is counted and kept over the walk of one file. */
interface Walk {
  /** Compressed chunks of generation parameters met so far. */
  compressedParameters: number;
  /** What the compressed raw profiles may inflate to. */
  readonly profileBudget: InflateBudget;
  /** What the compressed XMP and `Software` may inflate to: apart, so that neither uses up the other's. */
  readonly textBudget: InflateBudget;
  /** IPTC raw profiles, decoded. */
  readonly iptcProfiles: Uint8Array[];
  /** Whether a C2PA store was refused: any other is then not the only one. */
  isStoreRefused: boolean;
  readonly damage: FirstDamage;
}

/** The dimensions in `IHDR`, which only counts as the first chunk. */
export async function readPngDimensions(file: BoundedReader): Promise<Dimensions | null> {
  const chunk = new CheckedBytes(await file.read(PNG_SIGNATURE.length, HEADER_LENGTH + 8), 'damaged_structure');
  if (chunk.u32(0) !== IHDR_LENGTH || chunk.text(4, 4) !== 'IHDR') return null;
  return { width: chunk.u32(HEADER_LENGTH), height: chunk.u32(HEADER_LENGTH + 4) };
}

/**
 * Lifts the metadata out of a PNG. A chunk skipped for a wrong CRC is noted by
 * its keyword, or by its type when it has none. Damage inside a chunk spoils
 * only what it holds, and only a damaged chunk structure stops the walk; the
 * first damage met is thrown once everything else has been read (plugin ADR
 * 0008).
 */
export async function readPng(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const walk: Walk = {
    compressedParameters: 0,
    profileBudget: new InflateBudget(),
    textBudget: new InflateBudget(),
    iptcProfiles: [],
    isStoreRefused: false,
    damage: new FirstDamage(),
  };
  try {
    await walkChunks(file, payloads, walk);
  } catch (error) {
    walk.damage.note(error);
  }

  // The file has several stores, so none counts, even if only one could be kept (plugin ADR 0009).
  if (walk.isStoreRefused) payloads.c2pa.length = 0;

  try {
    const { blocks, damage } = findProfileBlocks(walk.iptcProfiles);
    payloads.iptc.push(...blocks);
    if (damage) walk.damage.note(damage);
  } catch (error) {
    walk.damage.note(error);
  }
  walk.damage.throwIfAny();
}

/**
 * Walks the chunks up to IEND. A chunk's data is read only when it is used:
 * all the others, image data included, are skipped by their length.
 */
async function walkChunks(file: BoundedReader, payloads: MetadataPayloads, walk: Walk): Promise<void> {
  let offset = PNG_SIGNATURE.length;

  for (let chunks = 0; chunks < MAX_CHUNKS; chunks++) {
    const header = new CheckedBytes(await file.read(offset, HEADER_LENGTH), 'damaged_structure');
    const length = header.u32(0);
    const type = header.text(4, 4);
    const start = offset + HEADER_LENGTH;
    if (length > MAX_CHUNK_LENGTH || length > file.size - start - CRC_LENGTH) throw new Damage('damaged_structure');

    if (type === 'IEND') return;
    try {
      await readChunk(file, { type, start, length }, payloads, walk);
    } catch (error) {
      walk.damage.note(error);
    }

    offset = start + length + CRC_LENGTH;
  }

  throw new Damage('over_limit');
}

/** Keeps what one chunk holds, if its type is one that holds metadata. */
async function readChunk(file: BoundedReader, chunk: Chunk, payloads: MetadataPayloads, walk: Walk): Promise<void> {
  const { type, start, length } = chunk;
  if (type === 'eXIf') {
    const block = await readChecked(file, chunk, MAX_EXIF_LENGTH);
    if (block !== null) payloads.exif.push(payloads.admit(block));
    else payloads.skippedTexts.push({ container: 'exif', field: type });
  } else if (type === 'caBX') {
    payloads.hasC2pa = true;
    try {
      const store = await readChecked(file, chunk, MAX_STORE_LENGTH);
      if (store) payloads.c2pa.push(payloads.admit(store));
    } catch (error) {
      walk.isStoreRefused = true;
      throw error;
    }
  } else if (isTextChunk(type)) {
    await readText(file, { type, start, length }, payloads, walk);
  }
}

/** Reads a text chunk's keyword, and its text only when the keyword is one the detector uses. */
async function readText(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
  payloads: MetadataPayloads,
  walk: Walk,
): Promise<void> {
  const probe = await file.read(chunk.start, Math.min(KEYWORD_PROBE, chunk.length));
  const end = probe.indexOf(0);
  if (end === -1) return; // Not a valid text chunk: skipped, as decoders do.

  const keyword = new CheckedBytes(probe, 'damaged_structure').text(0, end);
  if (isParametersKeyword(keyword)) {
    // Only the start is read, so its CRC cannot be checked.
    const length = Math.min(end + PARAMETERS_PROBE, chunk.length);
    const { body, isCompressed } = textBody(chunk.type, await file.read(chunk.start, length));
    if (isCompressed && ++walk.compressedParameters > MAX_COMPRESSED_PARAMETERS) throw new Damage('over_limit');

    const { bytes, cut, ended } = isCompressed
      ? inflate(body, PARAMETERS_HEAD)
      : { bytes: body.subarray(0, PARAMETERS_HEAD), cut: false, ended: true };
    if (isParametersHead(keyword, bytes)) payloads.parametersKeywords.push(keyword);
    // What was read of a stream that stops within the head still counts.
    if (length === chunk.length && !cut && !ended) throw new Damage('damaged_structure');
    return;
  }
  if (keyword === AIGC_KEYWORD) {
    if (!payloads.admitAigcLabel()) return;
    const text = await readFieldText(file, chunk);
    // The keyword is the label's own, so a damaged chunk is an unreadable label, and no damage to the file.
    const label = text && !text.isTruncated ? readPngLabel(text.bytes, text.cut) : 'uncertain';
    if (label) payloads.aigcLabels.push(label);
    return;
  }
  const field = FREE_TEXT_FIELDS.get(keyword.toLowerCase());
  if (field !== undefined) {
    if (!payloads.admitFreeText('png_text', field)) return;
    const text = await readFieldText(file, chunk);
    if (text && keyword === COMMENT_KEYWORD && isNovelAiSettings(text.bytes, text.cut)) {
      // Written by the tool, so it is no free text.
      payloads.hasNovelAiComment = true;
    } else if (text && !text.isTruncated) {
      payloads.freeTexts.push({ container: 'png_text', field, text: text.bytes });
    } else {
      payloads.skippedTexts.push({ container: 'png_text', field });
    }
    return;
  }

  const property = PNG_PROPERTIES.get(keyword);
  if (property) {
    if (!payloads.admitFreeText('png_property', property.field)) return;
    const text = await readFieldText(file, chunk);
    if (text && !text.isTruncated) payloads.pngProperties.push({ property, text: text.bytes });
    else payloads.skippedTexts.push({ container: 'png_property', field: property.field });
    return;
  }

  const profile = RAW_PROFILES.get(keyword);
  if (profile) {
    const data = await readRawProfile(file, chunk, profile.max, payloads, walk);
    if (data !== null) (profile.kind === 'iptc' ? walk.iptcProfiles : payloads[profile.kind]).push(data);
    else payloads.skippedTexts.push({ container: profile.kind, field: keyword });
    return;
  }

  const isXmp = keyword === XMP_KEYWORD;
  if (!isXmp && keyword !== SOFTWARE_KEYWORD) return;
  const text = await readWholeText(file, chunk, isXmp ? MAX_XMP_LENGTH : MAX_SOFTWARE_LENGTH, payloads, walk);
  if (text !== null) (isXmp ? payloads.xmp : payloads.pngSoftware).push(text);
  else payloads.skippedTexts.push({ container: isXmp ? 'xmp' : 'png_text', field: keyword });
}

/**
 * The data of an ImageMagick raw profile, or null when the chunk's CRC is
 * wrong. Only a sound one counts toward the caps on payloads, so that a damaged
 * one never takes the place of other metadata.
 */
async function readRawProfile(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
  max: number,
  payloads: MetadataPayloads,
  { profileBudget }: Walk,
): Promise<Uint8Array | null> {
  const data = await readChecked(file, chunk, maxRawProfileText(max) + KEYWORD_PROBE);
  if (!data) return null;

  const { body, isCompressed } = textBody(chunk.type, data);
  if (isCompressed) profileBudget.admit();
  const header = readRawProfileHeader(isCompressed ? inflate(body, MAX_HEADER_LENGTH).bytes : body);
  if (header.length > max) throw new Damage('over_limit');

  // One byte over is enough for the text to be refused.
  const text = isCompressed ? profileBudget.inflate(body, header.maxTextLength + 1).bytes : body;
  return payloads.admit(decodeRawProfile(text, header));
}

/** A chunk's text, or null when its CRC is wrong. Text over `max`, or whose compressed data is corrupt or cut, is Damage. */
async function readWholeText(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
  max: number,
  payloads: MetadataPayloads,
  { textBudget }: Walk,
): Promise<Uint8Array | null> {
  const data = await readChecked(file, chunk, max + KEYWORD_PROBE);
  if (!data) return null;

  const { body, isCompressed } = textBody(chunk.type, data);
  if (isCompressed) textBudget.admit();
  const { bytes, cut } = isCompressed ? textBudget.inflate(body, max) : { bytes: body, cut: body.length > max };
  if (cut) throw new Damage('over_limit');
  return payloads.admit(bytes);
}

/**
 * The text of a general chunk up to MAX_FIELD_LENGTH, and whether it is only
 * the start, because of the cap or of compressed data that stops early;
 * `isTruncated` tells the second from the first. Null when it is damaged, which
 * in such a chunk is no damage to the file.
 */
async function readFieldText(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
): Promise<{ bytes: Uint8Array; cut: boolean; isTruncated: boolean } | null> {
  const isWhole = chunk.length <= FIELD_PROBE;
  const data = isWhole ? await readChecked(file, chunk, FIELD_PROBE) : await file.read(chunk.start, FIELD_PROBE);
  if (!data) return null;

  try {
    const { body, isCompressed } = textBody(chunk.type, data);
    if (!isCompressed) {
      const cut = !isWhole || body.length > MAX_FIELD_LENGTH;
      return { bytes: body.subarray(0, MAX_FIELD_LENGTH), cut, isTruncated: false };
    }
    const { bytes, cut, ended } = inflate(body, MAX_FIELD_LENGTH);
    return { bytes, cut: !ended, isTruncated: isWhole && !cut && !ended };
  } catch (error) {
    if (error instanceof Damage) return null;
    throw error;
  }
}

/** What follows the keyword and the header fields in a text chunk's data, or in the start of it. */
export function textBody(type: TextChunkType, data: Uint8Array): { body: Uint8Array; isCompressed: boolean } {
  const fields = new CheckedBytes(data, 'damaged_structure');
  let position = fields.indexOfNul(0) + 1;
  let isCompressed = false;
  if (type === 'zTXt') {
    isCompressed = true;
    position += 1; // The compression method.
  } else if (type === 'iTXt') {
    isCompressed = fields.u8(position) === 1;
    position = fields.indexOfNul(position + 2) + 1; // The language tag, after the compression flag and method.
    position = fields.indexOfNul(position) + 1; // The translated keyword.
  }
  return { body: fields.slice(position, data.length - position), isCompressed };
}

/**
 * A chunk's data, or null when its CRC is wrong: a damaged ancillary chunk is
 * skipped, as decoders do, and the caller says so. One that cannot be read
 * whole, CRC included, is refused before any of it is read, so that it does not
 * use up what may still be read from the file.
 */
async function readChecked(file: BoundedReader, { type, start, length }: Chunk, max: number): Promise<Uint8Array | null> {
  if (length > max || length + CRC_LENGTH > file.remaining) throw new Damage('over_limit');

  const data = await readLong(file, start, length);
  const crc = new CheckedBytes(await file.read(start + length, CRC_LENGTH), 'damaged_structure').u32(0);
  return crc32(latin1Bytes(type), data) === crc ? data : null;
}

/** Reads in pieces what may be over the longest single read: the hex of a raw profile takes twice its data. */
async function readLong(file: BoundedReader, start: number, length: number): Promise<Uint8Array> {
  if (length <= MAX_READ_LENGTH) return file.read(start, length);

  const data = new Uint8Array(length);
  for (let done = 0; done < length; done += MAX_READ_LENGTH) {
    data.set(await file.read(start + done, Math.min(MAX_READ_LENGTH, length - done)), done);
  }
  return data;
}

export function isTextChunk(type: string): type is TextChunkType {
  return (TEXT_CHUNKS as readonly string[]).includes(type);
}

/** The CRC of each byte value, for the polynomial of the PNG specification (annex D). */
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc;
});

export function crc32(...parts: Uint8Array[]): number {
  let crc = 0xffffffff;
  for (const part of parts) {
    // The index is always below 256.
    for (const byte of part) crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
