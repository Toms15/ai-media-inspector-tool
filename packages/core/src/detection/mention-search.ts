import type { SkippedText } from '../domain/detection-result.ts';
import { createMention, type Signal } from '../domain/signal.ts';
import type { Container } from '../domain/vocabulary.ts';
import { findMentions } from './ai-mentions.ts';

/** Most bytes of free text searched in one file, counted as stored in it. */
const MAX_TOTAL_LENGTH = 2 * 1024 * 1024;

/** Most mentions kept from one file: enough for a person to look. */
const MAX_MENTIONS = 16;

/**
 * Looks for AI mentions in the free text of one file, whatever containers it
 * comes from. Only the entries matched are kept, never the text. A field past
 * the cap, or that cannot be read, is noted as skipped, which is no damage
 * (plugin ADR 0016).
 */
export class MentionSearch {
  readonly #signals = new Map<string, Signal>();
  readonly #skipped = new Map<string, SkippedText>();
  readonly #names = new Set<string>();
  #searched = 0;

  /** One Signal for each entry a field mentions. */
  get signals(): Signal[] {
    return [...this.#signals.values()];
  }

  /** The tool names, not the phrases, among the entries mentioned. */
  get names(): ReadonlySet<string> {
    return this.#names;
  }

  /** The fields skipped, each once. */
  get skipped(): SkippedText[] {
    return [...this.#skipped.values()];
  }

  /** Searches a text, or notes its field when it does not fit the cap. */
  read(container: Container, field: string, text: Uint8Array): void {
    if (this.admit(container, field, text.length)) this.search(container, field, text);
  }

  /**
   * Whether a text of this length, as stored, still fits the cap; its field is
   * noted when it does not. Asked before a text that must be decoded is.
   */
  admit(container: Container, field: string, length: number): boolean {
    if (length > MAX_TOTAL_LENGTH - this.#searched) {
      this.skip(container, field);
      return false;
    }
    this.#searched += length;
    return true;
  }

  /** Searches a text already admitted. */
  search(container: Container, field: string, text: Uint8Array): void {
    if (this.#signals.size >= MAX_MENTIONS) return;

    for (const { entry, isName } of findMentions(text)) {
      if (this.#signals.size >= MAX_MENTIONS) return;
      this.#signals.set(`${container} ${field} ${entry}`, createMention(entry, container, field));
      if (isName) this.#names.add(entry);
    }
  }

  skip(container: Container, field: string): void {
    this.#skipped.set(`${container} ${field}`, { container, field });
  }
}
