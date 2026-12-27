import type { Signal } from './signal.ts';
import type { Container, DetectedStatus, ErrorKind, ErrorReason, SignatureState } from './vocabulary.ts';

/**
 * A free-text field, or a PNG chunk, that could not be read and was skipped.
 * Only its name is kept: for a chunk that is not one field, its keyword or its type.
 */
export interface SkippedText {
  readonly container: Container;
  readonly field: string;
}

/** Whether, and how, a file carries C2PA provenance. Presence alone says nothing about AI. */
export type C2paProvenance =
  | { readonly presence: 'none'; readonly readable: true; readonly remote_manifest_uri: null }
  | { readonly presence: 'embedded'; readonly readable: boolean; readonly remote_manifest_uri: null }
  /** The URI is untrusted text: it is never fetched. */
  | { readonly presence: 'remote_reference'; readonly readable: true; readonly remote_manifest_uri: string };

/**
 * What the detector read in one file. The keys and values are those of the
 * plugin's shared corpus, plus the last three.
 */
export interface DetectionResult {
  readonly status: DetectedStatus;
  /** Every Signal found, also those that did not decide the status. */
  readonly signals: readonly Signal[];
  /** The first software the file names that is not blank, which may be an editor. */
  readonly tool: string | null;
  /** The AI tools the metadata names. A name does not prove the tool was used. */
  readonly ai_tools: readonly string[];
  /** ISO 8601 with offset. */
  readonly creation_date: string | null;
  readonly c2pa: C2paProvenance;
  readonly signature_state: SignatureState;
  /** Whether a Signature verifier found a failure only in an ingredient's manifest. */
  readonly ingredient_failure: boolean;
  readonly skipped_text: readonly SkippedText[];
  readonly error: ErrorKind | null;
  /** Set exactly when `error` is. */
  readonly error_reason: ErrorReason | null;
  readonly detector_version: string;
  readonly rules_version: string;
}
