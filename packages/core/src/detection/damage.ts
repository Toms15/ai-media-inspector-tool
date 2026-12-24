import type { ErrorReason } from '../domain/vocabulary.ts';

/**
 * A container is corrupt, or over a cap. Thrown by readers and parsers and
 * caught by the detector, which keeps what the intact containers gave (plugin
 * ADR 0008). It never reaches the caller of the core.
 */
export class Damage extends Error {
  readonly reason: ErrorReason;

  constructor(reason: ErrorReason) {
    super(reason);
    this.reason = reason;
  }
}

/**
 * The first damage a reader meets in a file, whether or not it stopped the
 * walk: the only one reported, once everything intact has been read.
 */
export class FirstDamage {
  #first: Damage | null = null;

  /** Notes what spoiled only a part of the file. Any error but a Damage is a defect of ours, and is thrown again. */
  note(error: unknown): void {
    if (!(error instanceof Damage)) throw error;
    this.#first ??= error;
  }

  throwIfAny(): void {
    if (this.#first) throw this.#first;
  }
}
