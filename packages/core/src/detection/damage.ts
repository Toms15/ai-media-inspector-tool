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
