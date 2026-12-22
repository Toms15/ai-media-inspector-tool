import { Inflate, Z_SYNC_FLUSH } from 'pako';
import { concatBytes } from './bytes.ts';
import { Damage } from './damage.ts';

/**
 * Input given to the decoder at once, in bytes. It can expand by about a
 * thousand times before the cap is checked again. The size is the plugin's:
 * damage counts only when it is in a piece read before the cap is reached.
 */
const STEP = 256;

/** Size of the decoder's output buffer, in bytes. */
const BUFFER_LENGTH = 4096;

/** The largest window of zlib data. Set, it also turns off the detection of gzip data. */
const WINDOW_BITS = 15;

export interface Inflated {
  /** At most as many bytes as the cap. */
  readonly bytes: Uint8Array;
  /** Whether there was more, past the cap. */
  readonly cut: boolean;
  /** Whether the stream came to its end, with the right checksum. Never true when cut. */
  readonly ended: boolean;
}

/**
 * Inflates zlib data without ever holding much more than `max` bytes of it.
 * Data that stops before its end gives all that can be read of it, and bytes
 * after its end are ignored. Corrupt data is Damage.
 *
 * `DecompressionStream` cannot do this: it reports data that is cut, corrupt
 * or followed by other bytes with one and the same error (ADR 0001).
 */
export function inflate(data: Uint8Array, max: number): Inflated {
  const parts: Uint8Array[] = [];
  let length = 0;

  const decoder = new Inflate({ windowBits: WINDOW_BITS, chunkSize: BUFFER_LENGTH });
  decoder.onData = (part) => {
    // Past the cap only the length matters. A copy, so that a short part does not keep the whole buffer.
    if (length <= max) parts.push(part.slice());
    length += part.length;
  };
  // The default one joins the parts again.
  decoder.onEnd = () => {};

  for (let offset = 0; offset < data.length && length <= max && !decoder.ended; offset += STEP) {
    decoder.push(data.subarray(offset, offset + STEP), Z_SYNC_FLUSH);
    if (decoder.err) throw new Damage('damaged_structure');
  }

  const cut = length > max;
  return { bytes: concatBytes(parts).subarray(0, max), cut, ended: decoder.ended && !cut };
}
