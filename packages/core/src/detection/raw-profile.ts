import { latin1Text } from './bytes.ts';
import { Damage } from './damage.ts';

/*
 * The text ImageMagick keeps a metadata profile in when it writes a PNG: a
 * blank line, the profile's name, its length in decimal, then its bytes in
 * hex, with line breaks among the digits.
 */

/** Longest header, in bytes. ImageMagick's own take about 15. */
export const MAX_HEADER_LENGTH = 64;

/**
 * White space accepted among the digits: one byte for every BYTES_PER_SPACE of
 * data (ImageMagick breaks a line every 36), and SPARE_SPACES more.
 */
const BYTES_PER_SPACE = 16;
const SPARE_SPACES = 64;

const SPACE = -1;
const INVALID = -2;

/** What each byte is among the digits: the value of a hex digit, SPACE or INVALID. */
const DIGITS = Int8Array.from({ length: 256 }, (_, byte) => {
  const character = String.fromCharCode(byte);
  if ('\n\r\t '.includes(character)) return SPACE;
  return /[0-9a-fA-F]/.test(character) ? Number.parseInt(character, 16) : INVALID;
});

export interface RawProfileHeader {
  /** Where the hex starts in the text. */
  readonly start: number;
  /** Bytes of data declared. */
  readonly length: number;
  /** Longest text the profile can take, header included, so that more is never inflated. */
  readonly maxTextLength: number;
}

/** Longest text a profile of `length` bytes can take, whatever its header. */
export function maxRawProfileText(length: number): number {
  return MAX_HEADER_LENGTH + maxHexLength(length);
}

/** Reads the header, from at least the first MAX_HEADER_LENGTH bytes of a text that has as many. */
export function readRawProfileHeader(text: Uint8Array): RawProfileHeader {
  const match = /^\n[^\n]+\n[ \t]*([0-9]{1,10})\n/.exec(latin1Text(text.subarray(0, MAX_HEADER_LENGTH)));
  if (!match) throw new Damage('damaged_structure');

  const start = match[0].length;
  const length = Number(match[1]);
  return { start, length, maxTextLength: start + maxHexLength(length) };
}

/** The data of a whole text. Damage unless it is the hex of exactly the length declared. */
export function decodeRawProfile(text: Uint8Array, { start, length, maxTextLength }: RawProfileHeader): Uint8Array {
  if (text.length > maxTextLength) throw new Damage('damaged_structure');

  // The digits present are counted before anything is allocated for the length declared.
  let digits = 0;
  for (let index = start; index < text.length; index++) {
    const digit = digitAt(text, index);
    if (digit === INVALID) throw new Damage('damaged_structure');
    if (digit !== SPACE) digits++;
  }
  if (digits !== 2 * length) throw new Damage('damaged_structure');

  const data = new Uint8Array(length);
  let position = 0;
  for (let index = start; index < text.length; index++) {
    const digit = digitAt(text, index);
    if (digit === SPACE) continue;
    // The high half of a byte comes first; its place is the number of digits halved.
    data[position >> 1] = ((data[position >> 1] as number) << 4) | digit; // Below `length`, as counted above.
    position++;
  }
  return data;
}

/** `index` is always inside the text, and a byte inside the table. */
function digitAt(text: Uint8Array, index: number): number {
  return DIGITS[text[index] as number] as number;
}

function maxHexLength(length: number): number {
  return 2 * length + Math.floor(length / BYTES_PER_SPACE) + SPARE_SPACES;
}
