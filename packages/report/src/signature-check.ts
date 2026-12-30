import type { DetectionResult } from '@imprinta/core';

/**
 * What came of checking the signature of one image with an outside Signature
 * verifier, which only the command does. `sound` goes with the state
 * `untrusted`. The next three are why it is `invalid`. After `failed`, nothing is
 * known and the state stays `not_verified`.
 */
export type SignatureCheck = 'sound' | InvalidReason | 'failed';

export type InvalidReason =
  /** Something in the file is not what was signed. */
  | 'changed'
  /** Only the certificate has expired, and nothing confirms when the file was signed. */
  | 'expired'
  | 'other';

/** The images whose signature was checked, or should have been. */
export interface SignatureCounts {
  readonly sound: number;
  readonly invalid: number;
  readonly failed: number;
  /** A part of the sound ones. */
  readonly ingredientFailures: number;
}

export const NO_SIGNATURES: SignatureCounts = { sound: 0, invalid: 0, failed: 0, ingredientFailures: 0 };

/** `counts` with one more image. */
export function countSignature(counts: SignatureCounts, check: SignatureCheck, { ingredient_failure }: DetectionResult): SignatureCounts {
  const kind = check === 'sound' || check === 'failed' ? check : 'invalid';
  return { ...counts, [kind]: counts[kind] + 1, ingredientFailures: counts.ingredientFailures + (ingredient_failure ? 1 : 0) };
}
