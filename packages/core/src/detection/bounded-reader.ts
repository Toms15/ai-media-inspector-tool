import { Damage } from './damage.ts';

/** Longest single read, in bytes. */
export const MAX_READ_LENGTH = 4 * 1024 * 1024;

/** Most bytes read from one file. */
const MAX_TOTAL_READ = 12 * 1024 * 1024;

/**
 * Bytes fetched at once for a short read. A container is walked in reads of a
 * few bytes, and each one on its own would be a trip to the disk.
 */
const WINDOW_LENGTH = 4096;

/**
 * Reads a file by offset and length, never as a whole. Every range is checked
 * against the file's size, and both one read and their total are capped.
 */
export class BoundedReader {
  readonly size: number;
  readonly #file: Blob | Uint8Array;
  #total = 0;
  #window: Uint8Array = new Uint8Array();
  #windowStart = 0;

  constructor(file: Blob | Uint8Array) {
    // A Node `Buffer` is a Uint8Array whose `slice` shares its memory instead of
    // copying it: a parser that changes its own copy would change the caller's file.
    this.#file = file instanceof Uint8Array ? new Uint8Array(file.buffer, file.byteOffset, file.length) : file;
    this.size = file instanceof Uint8Array ? file.length : file.size;
  }

  /** Bytes that may still be read. */
  get remaining(): number {
    return MAX_TOTAL_READ - this.#total;
  }

  /** Exactly `length` bytes from `offset`, or Damage. */
  async read(offset: number, length: number): Promise<Uint8Array> {
    if (offset < 0 || length < 0 || offset > this.size || length > this.size - offset) {
      throw new Damage('damaged_structure');
    }
    if (length > MAX_READ_LENGTH || length > this.remaining) {
      throw new Damage('over_limit');
    }
    this.#total += length;

    if (length > WINDOW_LENGTH) return this.#fetch(offset, length);

    const inWindow = offset >= this.#windowStart && offset + length <= this.#windowStart + this.#window.length;
    if (!inWindow) {
      this.#window = await this.#fetch(offset, Math.min(WINDOW_LENGTH, this.size - offset));
      this.#windowStart = offset;
    }
    const start = offset - this.#windowStart;
    return this.#window.subarray(start, start + length);
  }

  async #fetch(offset: number, length: number): Promise<Uint8Array> {
    if (this.#file instanceof Uint8Array) return this.#file.subarray(offset, offset + length);

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await this.#file.slice(offset, offset + length).arrayBuffer());
    } catch {
      // The file was removed or changed since it was chosen.
      throw new Damage('unreadable_file');
    }
    if (bytes.length !== length) throw new Damage('unreadable_file');
    return bytes;
  }
}
