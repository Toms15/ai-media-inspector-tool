import { decodeUtf8, trimAscii } from '../domain/text.ts';
import type { AigcLabel } from '../domain/vocabulary.ts';
import { readUserCommentLabel } from './aigc-label.ts';
import { CheckedBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';
import { isComfyUiValue, isUserCommentParameters, MAX_FIELD_LENGTH } from './generation-parameters.ts';
import type { MentionSearch } from './mention-search.ts';

/** Most entries read from one directory. */
const MAX_ENTRIES = 1024;

/** Some containers keep the header that JPEG puts before the TIFF block. */
const EXIF_HEADER = latin1Bytes('Exif\0\0');

const LITTLE_ENDIAN = latin1Bytes('II\x2a\0');
const BIG_ENDIAN = latin1Bytes('MM\0\x2a');

const BYTE = 1;
const ASCII = 2;
const UNDEFINED = 7;
/** EXIF 3.0. */
const UTF8 = 129;

/** The types whose values are read as free text. */
const TEXT_TYPES: readonly number[] = [BYTE, ASCII, UNDEFINED, UTF8];

/** Tags of the first directory (IFD0). */
const SOFTWARE = 0x0131;
const EXIF_DIRECTORY = 0x8769;

/** Tags of the first directory that ComfyUI writes its JSON into: Model, then downwards for each further key. */
const COMFYUI_TAGS = [
  [0x0110, 'Model'],
  [0x010f, 'Make'],
  [0x010e, 'ImageDescription'],
  [0x010d, 'DocumentName'],
] as const;

/** Tags of the first directory with free text. Those of Windows (XP) hold UTF-16, whatever the byte order of the file. */
const FREE_TEXT_TAGS = [
  { tag: 0x010e, field: 'ImageDescription', isUtf16: false },
  { tag: 0x010d, field: 'DocumentName', isUtf16: false },
  { tag: 0x9c9b, field: 'XPTitle', isUtf16: true },
  { tag: 0x9c9c, field: 'XPComment', isUtf16: true },
  { tag: 0x9c9f, field: 'XPSubject', isUtf16: true },
] as const;

/** Tags of the Exif directory. */
const DATE_TIME_ORIGINAL = 0x9003;
const USER_COMMENT = 0x9286;

/** The character codes a `UserComment` starts with. Those but the first are read alike, since what is looked for is ASCII. */
const UNICODE_CODE = latin1Bytes('UNICODE\0');
const OTHER_CODES = ['ASCII\0\0\0', 'JIS\0\0\0\0\0', '\0\0\0\0\0\0\0\0'].map(latin1Bytes);
const CODE_LENGTH = 8;

/** What the detector uses of a TIFF block. Software and the date are untrusted text, trimmed and never blank. */
export interface ExifFacts {
  readonly software: string | null;
  readonly dateTimeOriginal: string | null;
  /** Names of the fields holding generation parameters, whose text is not kept. */
  readonly generationParameters: readonly string[];
  /** What the AIGC label in `UserComment` says. */
  readonly aigcLabel: AigcLabel | null;
}

/** One directory entry. Its value is checked only when it is read. */
interface Entry {
  readonly type: number;
  /** Number of values, which for the types read here is their length in bytes. */
  readonly count: number;
  /** Where the entry's last field is: the value when it fits in 4 bytes, otherwise the value's offset. */
  readonly field: number;
}

type Directory = ReadonlyMap<number, Entry>;

/**
 * Reads a TIFF block, whatever container it was in. Only the first directory
 * and the Exif one are visited, so a loop of directories cannot trap it.
 *
 * A false header, directory or value of a tag that is read is Damage, and the
 * block then gives nothing. Any other tag is ignored, whatever its offset.
 *
 * The free text goes to `search` last, so that a damaged block leaves nothing
 * there. Text that holds generation parameters or an AIGC label is not free.
 */
export function parseExif(block: Uint8Array, search: MentionSearch): ExifFacts {
  const bytes = startsWith(block, EXIF_HEADER) ? block.subarray(EXIF_HEADER.length) : block;
  const littleEndian = startsWith(bytes, LITTLE_ENDIAN);
  if (!littleEndian && !startsWith(bytes, BIG_ENDIAN)) throw new Damage('damaged_exif');

  const tiff = new CheckedBytes(bytes, 'damaged_exif', littleEndian);
  const main = readDirectory(tiff, tiff.u32(4));

  const generationParameters: string[] = [];
  for (const [tag, name] of COMFYUI_TAGS) {
    const value = readValue(tiff, main.get(tag), [ASCII]);
    if (!value) continue;
    const start = value.subarray(0, MAX_FIELD_LENGTH);
    if (isComfyUiValue(start, value.length > MAX_FIELD_LENGTH)) generationParameters.push(name);
  }

  const pointer = main.get(EXIF_DIRECTORY);
  const exif: Directory = pointer ? readDirectory(tiff, tiff.u32(pointer.field)) : new Map();

  let aigcLabel: AigcLabel | null = null;
  let commentTexts: Uint8Array[] = [];
  const comment = readValue(tiff, exif.get(USER_COMMENT), TEXT_TYPES);
  if (comment) {
    const start = comment.subarray(0, CODE_LENGTH + MAX_FIELD_LENGTH);
    const cut = comment.length > start.length;
    const texts = userCommentTexts(start, littleEndian);
    commentTexts = texts;
    if (texts.some((text) => isUserCommentParameters(text, cut))) generationParameters.push('UserComment');
    // The first way of reading it that gives a label counts.
    for (const text of texts) aigcLabel ??= readUserCommentLabel(text, cut);
  }

  const software = readText(tiff, main.get(SOFTWARE));
  const dateTimeOriginal = readText(tiff, exif.get(DATE_TIME_ORIGINAL));

  if (exif.has(USER_COMMENT) && !aigcLabel && !generationParameters.includes('UserComment')) {
    if (!comment) search.skip('exif', 'UserComment');
    else if (search.admit('exif', 'UserComment', Math.min(comment.length, MAX_FIELD_LENGTH))) {
      for (const text of commentTexts) search.search('exif', 'UserComment', text);
    }
  }
  for (const { tag, field, isUtf16 } of FREE_TEXT_TAGS) {
    const entry = main.get(tag);
    if (!entry || generationParameters.includes(field)) continue;
    const text = readFreeText(tiff, entry);
    if (!text) search.skip('exif', field);
    else if (search.admit('exif', field, text.length)) {
      search.search('exif', field, isUtf16 ? utf16ToUtf8(text, 'utf-16le') : withoutEndNuls(text));
    }
  }

  return { software, dateTimeOriginal, generationParameters, aigcLabel };
}

/**
 * A free text up to its cap, or null when it is not text or has a false offset:
 * in a tag read only for the weakest Marker, that must not hide the others.
 */
function readFreeText(tiff: CheckedBytes, entry: Entry): Uint8Array | null {
  try {
    return readValue(tiff, entry, TEXT_TYPES)?.subarray(0, MAX_FIELD_LENGTH) ?? null;
  } catch (error) {
    if (error instanceof Damage) return null;
    throw error;
  }
}

/** The directory at `offset`. Of a repeated tag, the last entry counts. */
function readDirectory(tiff: CheckedBytes, offset: number): Directory {
  const count = tiff.u16(offset);
  if (count > MAX_ENTRIES) throw new Damage('over_limit');

  const entries = new Map<number, Entry>();
  for (let index = 0; index < count; index++) {
    const start = offset + 2 + 12 * index;
    tiff.slice(start, 12);
    entries.set(tiff.u16(start), { type: tiff.u16(start + 2), count: tiff.u32(start + 4), field: start + 8 });
  }
  return entries;
}

/** The bytes of a value of one of the given one-byte types; null when there is no such value. */
function readValue(tiff: CheckedBytes, entry: Entry | undefined, types: readonly number[]): Uint8Array | null {
  if (!entry || !types.includes(entry.type)) return null;
  return tiff.slice(entry.count <= 4 ? entry.field : tiff.u32(entry.field), entry.count);
}

function readText(tiff: CheckedBytes, entry: Entry | undefined): string | null {
  const value = readValue(tiff, entry, [BYTE, ASCII, UNDEFINED]);
  return (value && trimAscii(decodeUtf8(value))) || null;
}

/**
 * The text of a `UserComment` in UTF-8, one for each way it can be read. With
 * the code `UNICODE` it is UTF-16, in the order its byte order mark gives, or
 * else in the file's and in the other one. Some tools leave the code out: any
 * other start is text too.
 */
function userCommentTexts(value: Uint8Array, littleEndian: boolean): Uint8Array[] {
  const text = value.subarray(CODE_LENGTH);
  if (!startsWith(value, UNICODE_CODE)) {
    return [withoutEndNuls(OTHER_CODES.some((code) => startsWith(value, code)) ? text : value)];
  }

  if (text[0] === 0xfe && text[1] === 0xff) return [utf16ToUtf8(text.subarray(2), 'utf-16be')];
  if (text[0] === 0xff && text[1] === 0xfe) return [utf16ToUtf8(text.subarray(2), 'utf-16le')];
  const orders = littleEndian ? (['utf-16le', 'utf-16be'] as const) : (['utf-16be', 'utf-16le'] as const);
  return orders.map((order) => utf16ToUtf8(text, order));
}

/** The NULs that end a text would hide that its last character is cut. */
function withoutEndNuls(text: Uint8Array): Uint8Array {
  return text.subarray(0, text.findLastIndex((byte) => byte !== 0) + 1);
}

/** A last odd byte is dropped, and half of a surrogate pair becomes U+FFFD. */
function utf16ToUtf8(units: Uint8Array, order: 'utf-16be' | 'utf-16le'): Uint8Array {
  const whole = units.subarray(0, units.length - (units.length % 2));
  return new TextEncoder().encode(new TextDecoder(order, { ignoreBOM: true }).decode(whole));
}
