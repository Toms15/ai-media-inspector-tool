import { CheckedBytes } from './bytes.ts';
import { Damage } from './damage.ts';

/** Deepest nesting of arrays, maps and tags. */
const MAX_DEPTH = 16;

/** Most items decoded from one document. */
const MAX_ITEMS = 65_536;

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
 * C2PA requires deterministic encoding, so an indefinite length is Damage.
 */
export function decodeCbor(data: Uint8Array): Decoded {
  const bytes = new CheckedBytes(data, 'damaged_c2pa');
  let offset = 0;
  let items = 0;

  /** Moves past the bytes that follow an initial byte, and gives their start and length. */
  const skipArgument = (info: number): readonly [start: number, length: number] => {
    // The rest is reserved, or an indefinite length.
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

  // Its recursion is bounded by MAX_DEPTH, and a false count by the data or MAX_ITEMS.
  const readItem = (depth: number): Decoded => {
    if (depth > MAX_DEPTH || ++items > MAX_ITEMS) throw new Damage('over_limit');

    const initial = bytes.u8(offset++);
    const major = initial >> 5;
    const info = initial & 0x1f;

    if (major === 7) {
      // A simple value or a float.
      skipArgument(info);
      return info === 20 ? false : info === 21 ? true : null;
    }

    const argument = readArgument(info);
    switch (major) {
      case 0:
        return argument;
      case 1:
        return -1 - argument;
      case 2:
      case 3: {
        const text = bytes.text(offset, argument);
        offset += argument;
        return text;
      }
      case 4: {
        const list: Decoded[] = [];
        for (let index = 0; index < argument; index++) list.push(readItem(depth + 1));
        return list;
      }
      case 5: {
        const map = new Map<string, Decoded>();
        for (let index = 0; index < argument; index++) {
          const isText = bytes.u8(offset) >> 5 === 3;
          const key = readItem(depth + 1);
          const value = readItem(depth + 1);
          // The first of a repeated key counts.
          if (isText && typeof key === 'string' && !map.has(key)) map.set(key, value);
        }
        return map;
      }
      default: // A tag.
        return readItem(depth + 1);
    }
  };

  const value = readItem(0);
  if (offset !== bytes.length) throw new Damage('damaged_c2pa');
  return value;
}
