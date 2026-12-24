import { CheckedBytes } from './bytes.ts';
import { Damage } from './damage.ts';

/** Deepest nesting of arrays, maps and tags. */
const MAX_DEPTH = 16;

/**
 * Most items decoded from one document. Each chunk of a string counts as one,
 * a break code does not. JSON has the same cap, with a count of its own.
 */
export const MAX_ITEMS = 65_536;

/** The additional information of an item of indefinite length. */
const INDEFINITE = 31;

/** The byte that ends an item of indefinite length. */
const BREAK_CODE = 0xff;

/**
 * A value decoded from a manifest, which is untrusted. A string has one
 * character per byte, so that comparing it is comparing bytes.
 */
export type Decoded = null | boolean | number | string | readonly Decoded[] | DecodedMap;

export type DecodedMap = ReadonlyMap<string, Decoded>;

/**
 * Decodes the one CBOR item (RFC 8949) that `data` holds, as far as reading
 * C2PA needs it: byte strings become strings like text, a tag gives the item
 * it is on, a map keeps only its text keys, and floats and most simple values
 * become null.
 *
 * C2PA requires deterministic encoding, yet real files hold strings, lists and
 * maps of indefinite length, so those are read (plugin ADR 0009). A break code
 * anywhere but at the end of one is Damage.
 */
export function decodeCbor(data: Uint8Array): Decoded {
  const bytes = new CheckedBytes(data, 'damaged_c2pa');
  let offset = 0;
  let items = 0;

  /** Moves past the bytes that follow an initial byte, and gives their start and length. */
  const skipArgument = (info: number): readonly [start: number, length: number] => {
    // The rest is reserved, a break code, or an indefinite length where none is allowed.
    if (info > 27) throw new Damage('damaged_c2pa');

    const start = offset;
    const length = info < 24 ? 0 : 2 ** (info - 24);
    bytes.slice(start, length);
    offset += length;
    return [start, length];
  };

  const readArgument = (info: number): number => {
    const [start, length] = skipArgument(info);
    switch (length) {
      case 0:
        return info;
      case 1:
        return bytes.u8(start);
      case 2:
        return bytes.u16(start);
      case 4:
        return bytes.u32(start);
      default:
        // Rounded above 2^53, but never down to a length that fits.
        return Number(bytes.u64(start));
    }
  };

  const countItem = (): void => {
    if (++items > MAX_ITEMS) throw new Damage('over_limit');
  };

  /** Whether an item of `count` entries has one at `index`. Without a count a break code ends it, and is passed over. */
  const hasEntry = (index: number, count: number | null): boolean => {
    if (count !== null) return index < count;
    if (bytes.u8(offset) !== BREAK_CODE) return true;
    offset++;
    return false;
  };

  const readText = (length: number): string => {
    const text = bytes.text(offset, length);
    offset += length;
    return text;
  };

  /** Joins the chunks of a string of indefinite length: strings of its own major type, each with a length. */
  const readChunks = (major: number): string => {
    const chunks: string[] = [];
    while (hasEntry(chunks.length, null)) {
      countItem();
      const initial = bytes.u8(offset++);
      if (initial >> 5 !== major) throw new Damage('damaged_c2pa');
      chunks.push(readText(readArgument(initial & 0x1f)));
    }
    return chunks.join('');
  };

  // Its recursion is bounded by MAX_DEPTH, and a false count by the data or MAX_ITEMS.
  const readItem = (depth: number): Decoded => {
    if (depth > MAX_DEPTH) throw new Damage('over_limit');
    countItem();

    const initial = bytes.u8(offset++);
    const major = initial >> 5;
    const info = initial & 0x1f;

    if (major === 7) {
      // A simple value or a float.
      skipArgument(info);
      return info === 20 ? false : info === 21 ? true : null;
    }

    if (major >= 2 && major <= 5) {
      const count = info === INDEFINITE ? null : readArgument(info);
      if (major === 4) return readList(count, depth);
      if (major === 5) return readMap(count, depth);
      return count === null ? readChunks(major) : readText(count);
    }

    const argument = readArgument(info);
    if (major === 6) return readItem(depth + 1); // A tag.
    return major === 0 ? argument : -1 - argument;
  };

  const readList = (count: number | null, depth: number): readonly Decoded[] => {
    const list: Decoded[] = [];
    while (hasEntry(list.length, count)) list.push(readItem(depth + 1));
    return list;
  };

  const readMap = (count: number | null, depth: number): DecodedMap => {
    const map = new Map<string, Decoded>();
    for (let index = 0; hasEntry(index, count); index++) {
      const isText = bytes.u8(offset) >> 5 === 3;
      const key = readItem(depth + 1);
      const value = readItem(depth + 1);
      // The first of a repeated key counts.
      if (isText && typeof key === 'string' && !map.has(key)) map.set(key, value);
    }
    return map;
  };

  const value = readItem(0);
  if (offset !== bytes.length) throw new Damage('damaged_c2pa');
  return value;
}
