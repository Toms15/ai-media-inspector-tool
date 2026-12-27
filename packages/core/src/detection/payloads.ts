import type { SkippedText } from '../domain/detection-result.ts';
import type { AigcLabel, Container } from '../domain/vocabulary.ts';
import { MAX_LABELS } from './aigc-label.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { Damage } from './damage.ts';
import type { PngProperty } from './png-properties.ts';

/** Most bytes of metadata kept from one file. */
export const MAX_TOTAL_LENGTH = 8 * 1024 * 1024;

/** Most payloads kept from one file. */
const MAX_PAYLOADS = 256;

/** Most free texts read from the PNG text, XMP properties included, and the JPEG comments of one file. */
const MAX_FREE_TEXTS = 32;

/** The raw text of a field a person may have typed in. */
export interface FreeText {
  readonly container: Container;
  /** Name of the field. */
  readonly field: string;
  readonly text: Uint8Array;
}

/** The raw metadata a container reader lifted out of one file, before it is parsed. */
export class MetadataPayloads {
  /** XMP packets. */
  readonly xmp: Uint8Array[] = [];

  /** The Extended XMP the first packet names, joined, with its GUID. Only JPEG has one. */
  extendedXmp: { readonly guid: string; readonly packet: Uint8Array } | null = null;

  /** TIFF blocks holding EXIF. */
  readonly exif: Uint8Array[] = [];

  /** IPTC IIM blocks. */
  readonly iptc: Uint8Array[] = [];

  /** The texts of PNG `Software` chunks. */
  readonly pngSoftware: Uint8Array[] = [];

  /** C2PA manifest stores. */
  readonly c2pa: Uint8Array[] = [];

  /** Whether the file embeds a C2PA manifest store, also one that could not be put in `c2pa`. */
  hasC2pa = false;

  /** Keywords of the PNG text chunks holding generation parameters, whose text is not kept. */
  readonly parametersKeywords: string[] = [];

  /** Whether a PNG `Comment` holds NovelAI's settings. They count only beside its `Software`. */
  hasNovelAiComment = false;

  /** Free text of a PNG or a JPEG, at most MAX_FIELD_LENGTH bytes each. */
  readonly freeTexts: FreeText[] = [];

  /** The XMP properties in PNG text chunks of their own, at most MAX_FIELD_LENGTH bytes of text each. One can be the prompt. */
  readonly pngProperties: { readonly property: PngProperty; readonly text: Uint8Array }[] = [];

  /** The free text of a PNG or a JPEG, or the PNG properties, that could not be read or were one too many, and the PNG chunks with a wrong CRC. */
  readonly skippedTexts: SkippedText[] = [];

  /** What the AIGC labels in PNG text say. Their text is not kept. */
  readonly aigcLabels: AigcLabel[] = [];

  #length = 0;
  #count = 0;
  #freeTextsRead = 0;
  #aigcLabels = 0;

  /**
   * Counts a payload about to be kept against the caps, and gives it back. A
   * refused one is not counted, so later ones that fit are still kept.
   */
  admit(payload: Uint8Array): Uint8Array {
    this.checkRoom(payload.length);
    this.#length += payload.length;
    this.#count++;
    return payload;
  }

  /** Refuses a payload of this length as `admit` would, but before it is read. Counts nothing. */
  checkRoom(length: number): void {
    if (length > MAX_TOTAL_LENGTH - this.#length || this.#count >= MAX_PAYLOADS) throw new Damage('over_limit');
  }

  /** Reads and counts a payload that is one range of the file, unless the caps refuse it. */
  async readFrom(file: BoundedReader, start: number, length: number): Promise<Uint8Array> {
    this.checkRoom(length);
    return this.admit(await file.read(start, length));
  }

  /** Whether one more free text may be read. They have a cap of their own, and more of them are skipped, no damage. */
  admitFreeText(container: Container, field: string): boolean {
    if (this.#freeTextsRead >= MAX_FREE_TEXTS) {
      this.skippedTexts.push({ container, field });
      return false;
    }
    this.#freeTextsRead++;
    return true;
  }

  /** Whether one more AIGC label may be read from PNG text. Blank and damaged ones count, and more of them are no damage. */
  admitAigcLabel(): boolean {
    return ++this.#aigcLabels <= MAX_LABELS;
  }
}
