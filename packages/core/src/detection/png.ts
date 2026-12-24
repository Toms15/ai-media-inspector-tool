import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, latin1Bytes } from './bytes.ts';
import { Damage } from './damage.ts';
import { isNovelAiSettings, isParametersHead, isParametersKeyword, MAX_FIELD_LENGTH } from './generation-parameters.ts';
import { inflate } from './inflate.ts';
import { MAX_STORE_LENGTH } from './jumbf.ts';
import type { MetadataPayloads } from './payloads.ts';
import { MAX_XMP_LENGTH } from './xmp.ts';

export const PNG_SIGNATURE = latin1Bytes('\x89PNG\r\n\x1a\n');

/** Most chunks walked. A large image splits its data into many. */
const MAX_CHUNKS = 100_000;

/** Largest chunk length the PNG specification allows. */
const MAX_CHUNK_LENGTH = 0x7fffffff;

/** The length and the type before a chunk's data. */
const HEADER_LENGTH = 8;
const CRC_LENGTH = 4;

/** Largest `eXIf` chunk read, in bytes. */
const MAX_EXIF_LENGTH = 1024 * 1024;

/** Largest `Software` text, compressed or not, in bytes. */
const MAX_SOFTWARE_LENGTH = 64 * 1024;

/** Bytes read to find a text chunk's keyword: at most 79 characters and its NUL. */
const KEYWORD_PROBE = 80;

const XMP_KEYWORD = 'XML:com.adobe.xmp';
const SOFTWARE_KEYWORD = 'Software';
/** A general keyword, which NovelAI writes its settings under. */
const COMMENT_KEYWORD = 'Comment';

/** Keywords of free text, in lower case: tools write them in any. */
const FREE_TEXT_KEYWORDS: readonly string[] = ['title', 'description', 'comment'];

/** Bytes of generation parameters inflated to recognise them: never the whole prompt. */
const PARAMETERS_HEAD = 64;

/** Bytes read after the keyword of generation parameters, enough to inflate their head. */
const PARAMETERS_PROBE = 1024;

/**
 * Most compressed chunks of generation parameters inflated in one file. A few
 * hundred bytes inflate to about 260 KB before their head can be checked.
 */
const MAX_COMPRESSED_PARAMETERS = 32;

/** Most bytes read of a general text chunk: enough to inflate the cap from data that barely compresses. */
const FIELD_PROBE = 2 * MAX_FIELD_LENGTH + KEYWORD_PROBE;

const TEXT_CHUNKS = ['tEXt', 'zTXt', 'iTXt'] as const;
type TextChunkType = (typeof TEXT_CHUNKS)[number];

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
  /** The first damage met that did not stop the walk. */
  damage: Damage | null;
}

/**
 * Walks the chunks up to IEND. A chunk's data is read only when it is used:
 * all the others, image data included, are skipped by their length.
 */
export async function readPng(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const walk: Walk = { compressedParameters: 0, damage: null };
  try {
    await walkChunks(file, payloads, walk);
  } catch (error) {
    // Damage met before the one that stopped the walk is the one reported.
    throw error instanceof Damage ? (walk.damage ?? error) : error;
  }
  if (walk.damage) throw walk.damage;
}

async function walkChunks(file: BoundedReader, payloads: MetadataPayloads, walk: Walk): Promise<void> {
  let offset = PNG_SIGNATURE.length;

  for (let chunks = 0; chunks < MAX_CHUNKS; chunks++) {
    const header = new CheckedBytes(await file.read(offset, HEADER_LENGTH), 'damaged_structure');
    const length = header.u32(0);
    const type = header.text(4, 4);
    const start = offset + HEADER_LENGTH;
    if (length > MAX_CHUNK_LENGTH || length > file.size - start - CRC_LENGTH) throw new Damage('damaged_structure');

    if (type === 'IEND') return;
    if (type === 'eXIf') {
      const block = await readChecked(file, { type, start, length }, MAX_EXIF_LENGTH);
      if (block) payloads.exif.push(payloads.admit(block));
    } else if (type === 'caBX') {
      payloads.hasC2pa = true;
      const store = await readChecked(file, { type, start, length }, MAX_STORE_LENGTH);
      if (store) payloads.c2pa.push(payloads.admit(store));
    } else if (isTextChunk(type)) {
      await readText(file, { type, start, length }, payloads, walk);
    }

    offset = start + length + CRC_LENGTH;
  }

  throw new Damage('over_limit');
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
    const { body, isCompressed } = textBody(
      chunk.type,
      await file.read(chunk.start, Math.min(end + PARAMETERS_PROBE, chunk.length)),
    );
    if (isCompressed && ++walk.compressedParameters > MAX_COMPRESSED_PARAMETERS) {
      walk.damage ??= new Damage('over_limit');
      return;
    }
    const head = isCompressed ? inflate(body, PARAMETERS_HEAD).bytes : body.subarray(0, PARAMETERS_HEAD);
    if (isParametersHead(keyword, head)) payloads.parametersKeywords.push(keyword);
    return;
  }
  if (FREE_TEXT_KEYWORDS.includes(keyword.toLowerCase())) {
    // Every free text counts against the cap, but no rule reads the other ones yet.
    if (!payloads.admitFreeText() || keyword !== COMMENT_KEYWORD) return;
    const text = await readFieldText(file, chunk);
    if (text && isNovelAiSettings(text.bytes, text.cut)) payloads.hasNovelAiComment = true;
    return;
  }

  switch (keyword) {
    case XMP_KEYWORD:
      await keepWholeText(file, chunk, MAX_XMP_LENGTH, payloads, payloads.xmp);
      break;
    case SOFTWARE_KEYWORD:
      await keepWholeText(file, chunk, MAX_SOFTWARE_LENGTH, payloads, payloads.pngSoftware);
      break;
  }
}

/** Puts a chunk's text into `kept`. Text over `max`, or whose compressed data is corrupt or cut, is Damage. */
async function keepWholeText(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
  max: number,
  payloads: MetadataPayloads,
  kept: Uint8Array[],
): Promise<void> {
  const data = await readChecked(file, chunk, max + KEYWORD_PROBE);
  if (!data) return;

  const { body, isCompressed } = textBody(chunk.type, data);
  const { bytes, cut, ended } = isCompressed ? inflate(body, max) : { bytes: body, cut: body.length > max, ended: true };
  if (cut) throw new Damage('over_limit');
  if (!ended) throw new Damage('damaged_structure');
  kept.push(payloads.admit(bytes));
}

/**
 * The text of a general chunk up to MAX_FIELD_LENGTH, and whether it is only
 * the start, because of the cap or of compressed data that stops early. Null
 * when it is damaged, which in such a chunk is no damage to the file.
 */
async function readFieldText(
  file: BoundedReader,
  chunk: Chunk<TextChunkType>,
): Promise<{ bytes: Uint8Array; cut: boolean } | null> {
  const isWhole = chunk.length <= FIELD_PROBE;
  const data = isWhole ? await readChecked(file, chunk, FIELD_PROBE) : await file.read(chunk.start, FIELD_PROBE);
  if (!data) return null;

  try {
    const { body, isCompressed } = textBody(chunk.type, data);
    if (!isCompressed) {
      return { bytes: body.subarray(0, MAX_FIELD_LENGTH), cut: !isWhole || body.length > MAX_FIELD_LENGTH };
    }
    const { bytes, ended } = inflate(body, MAX_FIELD_LENGTH);
    return { bytes, cut: !ended };
  } catch (error) {
    if (error instanceof Damage) return null;
    throw error;
  }
}

/** What follows the keyword and the header fields in a text chunk's data, or in the start of it. */
function textBody(type: TextChunkType, data: Uint8Array): { body: Uint8Array; isCompressed: boolean } {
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

/** A chunk's data, or null when its CRC is wrong: a damaged ancillary chunk is skipped, as decoders do. */
async function readChecked(file: BoundedReader, { type, start, length }: Chunk, max: number): Promise<Uint8Array | null> {
  if (length > max) throw new Damage('over_limit');

  const data = await file.read(start, length);
  const crc = new CheckedBytes(await file.read(start + length, CRC_LENGTH), 'damaged_structure').u32(0);
  return crc32(latin1Bytes(type), data) === crc ? data : null;
}

function isTextChunk(type: string): type is TextChunkType {
  return (TEXT_CHUNKS as readonly string[]).includes(type);
}

/** The CRC of each byte value, for the polynomial of the PNG specification (annex D). */
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc;
});

function crc32(...parts: Uint8Array[]): number {
  let crc = 0xffffffff;
  for (const part of parts) {
    // The index is always below 256.
    for (const byte of part) crc = (CRC_TABLE[(crc ^ byte) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
