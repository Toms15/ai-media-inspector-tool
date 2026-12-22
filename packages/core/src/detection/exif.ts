import { decodeUtf8, trimAscii } from '../domain/text.ts';
import { CheckedBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';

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

/** Tags of the first directory (IFD0). */
const DOCUMENT_NAME = 0x010d;
const IMAGE_DESCRIPTION = 0x010e;
const MAKE = 0x010f;
const MODEL = 0x0110;
const SOFTWARE = 0x0131;
const EXIF_DIRECTORY = 0x8769;

/** Tags of the Exif directory. */
const DATE_TIME_ORIGINAL = 0x9003;
const USER_COMMENT = 0x9286;

/** The EXIF values the detector uses: untrusted text, trimmed and never blank. */
export interface ExifFacts {
  readonly software: string | null;
  readonly dateTimeOriginal: string | null;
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
 */
export function parseExif(block: Uint8Array): ExifFacts {
  const bytes = startsWith(block, EXIF_HEADER) ? block.subarray(EXIF_HEADER.length) : block;
  const littleEndian = startsWith(bytes, LITTLE_ENDIAN);
  if (!littleEndian && !startsWith(bytes, BIG_ENDIAN)) throw new Damage('damaged_exif');

  const tiff = new CheckedBytes(bytes, 'damaged_exif', littleEndian);
  const main = readDirectory(tiff, tiff.u32(4));
  const pointer = main.get(EXIF_DIRECTORY);
  const exif: Directory = pointer ? readDirectory(tiff, tiff.u32(pointer.field)) : new Map();

  // Generation parameters may be in these tags. No rule reads their text yet,
  // but a value outside the block could hide a `generated`, so it is damage
  // already (plugin ADR 0016).
  for (const tag of [DOCUMENT_NAME, IMAGE_DESCRIPTION, MAKE, MODEL]) readValue(tiff, main.get(tag), [ASCII]);
  readValue(tiff, exif.get(USER_COMMENT), [BYTE, ASCII, UNDEFINED, UTF8]);

  return {
    software: readText(tiff, main.get(SOFTWARE)),
    dateTimeOriginal: readText(tiff, exif.get(DATE_TIME_ORIGINAL)),
  };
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
