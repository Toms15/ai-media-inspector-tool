import { deriveVerdict, type DetectionResult, type Verdict } from '@ai-media-inspector/core';

/*
 * What the provenance metadata of a file tells, by the rules of plugin ADR 0017.
 */

/**
 * The containers where a Digital Source Type counts as IPTC: the XMP, and the
 * PNG property chunks, which are copies of it. Strings and not Containers,
 * because `png_property` reaches the core with #63.
 */
const IPTC_CONTAINERS: ReadonlySet<string> = new Set(['xmp', 'png_property']);

/** Whether a file has an IPTC Digital Source Type of any value, which is no declaration of AI. */
export function hasIptc({ signals }: DetectionResult): boolean {
  return signals.some(({ kind, container }) => kind === 'digital_source_type' && IPTC_CONTAINERS.has(container));
}

/** Whether a file was read in full, so that what was not found can be called absent. */
export function isReadInFull({ status, error }: DetectionResult): boolean {
  return error === null && status !== 'unsupported' && status !== 'error';
}

/** What decided the status: null when the Signals do not give it, as with an `error`. */
export function decidingVerdict(result: DetectionResult): Verdict | null {
  const verdict = deriveVerdict(result.signals, result.signature_state, result.ingredient_failure);
  return verdict.status === result.status ? verdict : null;
}
