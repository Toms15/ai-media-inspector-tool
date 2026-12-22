import type { DetectionResult } from './detection-result.ts';
import { deriveVerdict } from './verdict.ts';

/**
 * What a Signature verifier concluded about an embedded manifest store. The
 * state is that of the active manifest alone. A failure found only in an
 * ingredient's manifest is told apart, and not beside an invalid one.
 */
export type SignatureOutcome =
  | { readonly signature_state: 'valid' | 'untrusted'; readonly ingredient_failure: boolean }
  | { readonly signature_state: 'invalid'; readonly ingredient_failure: false };

/**
 * The result with the outcome of an outside Signature verifier (plugin ADR
 * 0015): the Signals stay and the status is drawn from them again. The core
 * has no verifier of its own.
 *
 * An `error` stays, and without an embedded store there is nothing to verify.
 */
export function applySignatureOutcome(result: DetectionResult, outcome: SignatureOutcome): DetectionResult {
  if (result.c2pa.presence !== 'embedded') return result;

  const { signature_state, ingredient_failure } = outcome;
  // A partial read has an AI Signal, which no outcome turns into `no_marker`.
  const status =
    result.status === 'error'
      ? result.status
      : deriveVerdict(result.signals, signature_state, ingredient_failure).status;
  return { ...result, status, signature_state, ingredient_failure };
}
