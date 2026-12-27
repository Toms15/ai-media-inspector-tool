import type { ErrorReason } from '../domain/vocabulary.ts';
import { Damage } from './damage.ts';

/** The bytes of a string of characters up to U+00FF, such as a file signature. */
export function latin1Bytes(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

/** Bytes made into text at once: each one is an argument of a call, and an engine limits their number. */
const TEXT_STEP = 8192;

/** The bytes as text with one character per byte, the opposite of `latin1Bytes`. */
export function latin1Text(bytes: Uint8Array): string {
  let text = '';
  for (let start = 0; start < bytes.length; start += TEXT_STEP) {
    text += String.fromCharCode(...bytes.subarray(start, start + TEXT_STEP));
  }
  return text;
}

export function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  return bytes.length >= prefix.length && prefix.every((byte, index) => bytes[index] === byte);
}

export function concatBytes(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

/**
 * Reads integers and slices from metadata already in memory. A range outside
 * it is Damage with the reason given, never a short read. Integers are
 * big-endian unless told otherwise.
 */
export class CheckedBytes {
  readonly length: number;
  readonly #bytes: Uint8Array;
  readonly #view: DataView;
  readonly #reason: ErrorReason;
  readonly #littleEndian: boolean;

  constructor(bytes: Uint8Array, reason: ErrorReason, littleEndian = false) {
    this.length = bytes.length;
    this.#bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.#reason = reason;
    this.#littleEndian = littleEndian;
  }

  slice(offset: number, length: number): Uint8Array {
    this.#check(offset, length);
    return this.#bytes.subarray(offset, offset + length);
  }

  u8(offset: number): number {
    this.#check(offset, 1);
    return this.#view.getUint8(offset);
  }

  u16(offset: number): number {
    this.#check(offset, 2);
    return this.#view.getUint16(offset, this.#littleEndian);
  }

  u32(offset: number): number {
    this.#check(offset, 4);
    return this.#view.getUint32(offset, this.#littleEndian);
  }

  /** As a bigint, since a number is not exact above 2^53. One that needs the 64th bit is Damage, as in the plugin. */
  u64(offset: number): bigint {
    this.#check(offset, 8);
    const value = this.#view.getBigUint64(offset, this.#littleEndian);
    if (value >= 2n ** 63n) throw new Damage(this.#reason);
    return value;
  }

  /** Text with one character per byte. */
  text(offset: number, length: number): string {
    return latin1Text(this.slice(offset, length));
  }

  /** The position of the first NUL from `offset` on, which must be there. */
  indexOfNul(offset: number): number {
    const position = this.#bytes.indexOf(0, offset);
    if (position === -1) throw new Damage(this.#reason);
    return position;
  }

  #check(offset: number, length: number): void {
    if (offset < 0 || length < 0 || offset > this.length || length > this.length - offset) {
      throw new Damage(this.#reason);
    }
  }
}
