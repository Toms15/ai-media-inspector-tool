import { Damage } from './damage.ts';

/** Most bytes of metadata kept from one file. */
const MAX_TOTAL_LENGTH = 8 * 1024 * 1024;

/** Most payloads kept from one file. */
const MAX_PAYLOADS = 256;

/** The raw metadata a container reader lifted out of one file, before it is parsed. */
export class MetadataPayloads {
  /** XMP packets. */
  readonly xmp: Uint8Array[] = [];

  #length = 0;
  #count = 0;

  /** Counts a payload about to be kept against the caps, and gives it back. */
  admit(payload: Uint8Array): Uint8Array {
    this.#length += payload.length;
    this.#count++;
    if (this.#length > MAX_TOTAL_LENGTH || this.#count > MAX_PAYLOADS) throw new Damage('over_limit');
    return payload;
  }
}
