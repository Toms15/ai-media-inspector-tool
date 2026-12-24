import { Damage } from './damage.ts';
import { inflate, type Inflated } from './inflate.ts';

/** Most compressed texts inflated: a few hundred bytes can inflate to about 260 KB before any cap is checked. */
const MAX_STREAMS = 256;

/** Most text inflated, in bytes: at least about twice what the sound ones can take. */
const MAX_TEXT = 32 * 1024 * 1024;

/** Most bytes one byte of deflate data can inflate to. */
const MAX_DEFLATE_RATIO = 1032;

/**
 * What the compressed texts of one file may inflate to in all, sound or not.
 * A damaged text counts toward no cap of MetadataPayloads and does not stop
 * the walk, so without this a file could have thousands of them inflated.
 */
export class InflateBudget {
  #streams = 0;
  #left = MAX_TEXT;

  /** Counts one more compressed text, before any of it is inflated. */
  admit(): void {
    if (++this.#streams > MAX_STREAMS) throw new Damage('over_limit');
  }

  /**
   * At most `max` bytes of a compressed text, and whether there was more. One
   * that stops before its end is Damage. How far a corrupt one got is not
   * known, so it counts as the most its bytes could have inflated to.
   */
  inflate(data: Uint8Array, max: number): Pick<Inflated, 'bytes' | 'cut'> {
    const left = this.#left;
    const cap = Math.min(max, left);
    this.#left -= Math.min(cap, MAX_DEFLATE_RATIO * data.length);

    const { bytes, cut, ended } = inflate(data, cap);
    this.#left = left - bytes.length;

    if (cut && cap < max) throw new Damage('over_limit');
    if (!cut && !ended) throw new Damage('damaged_structure');
    return { bytes, cut };
  }
}
