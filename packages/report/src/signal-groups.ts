import {
  deriveVerdict,
  indicatedStatus,
  type AiStatus,
  type DetectedStatus,
  type DetectionResult,
  type Signal,
  type SignalKind,
} from '@ai-media-inspector/core';
import { decidingVerdict, isSourceType } from './provenance.ts';

/** Why a Signal is only other information. */
export type InformationReason =
  /** Its kind never decides the status. */
  | 'information_only'
  /** Its value is no Marker, such as `digitalCapture`. */
  | 'not_a_marker'
  /** It comes from a C2PA manifest whose signature is invalid. */
  | 'invalid_signature'
  /** It gives `edited` when the status is `generated`, or the reverse. */
  | 'conflict';

/** The Signals of a file by their part in its status (plugin ADR 0017). Each is in one group, in the order of the result. */
export interface SignalGroups {
  readonly deciding: Signal | null;
  /** The other AI Signals that do not conflict with the status. */
  readonly traces: readonly Signal[];
  /** Whether `traces` are Confirmations: a Digital Source Type already gives the status, `generated` or `edited`. */
  readonly isConfirmed: boolean;
  readonly information: readonly { readonly signal: Signal; readonly reason: InformationReason }[];
}

const IS_INFORMATION_ONLY: Readonly<Record<SignalKind, boolean>> = {
  digital_source_type: false,
  aigc_label: false,
  generation_parameters: false,
  iptc_ai_field: false,
  known_generator: false,
  ai_mention: false,
  iptc_ai_information: true,
  ai_disclosure: true,
  declared_watermark: true,
};

/** Groups the Signals of a file. When they do not give its status, none decides, confirms or conflicts. */
export function groupSignals(result: DetectionResult): SignalGroups {
  const { signals, signature_state, ingredient_failure } = result;
  const verdict = decidingVerdict(result);
  const definite = verdict && isDefinite(verdict.status) ? verdict.status : null;

  const traces: Signal[] = [];
  const information: { signal: Signal; reason: InformationReason }[] = [];
  for (const signal of signals) {
    if (signal === verdict?.signal) continue;
    const reason = informationReason(signal, result, definite);
    if (reason === null) traces.push(signal);
    else information.push({ signal, reason });
  }

  const bySourceTypes = deriveVerdict(signals.filter(isSourceType), signature_state, ingredient_failure);
  const isConfirmed = definite !== null && bySourceTypes.status === definite;
  return { deciding: verdict?.signal ?? null, traces, isConfirmed, information };
}

/** Why a Signal that did not decide is only other information: null when it is an AI Signal that counts and does not conflict. */
function informationReason(
  signal: Signal,
  { signature_state, ingredient_failure }: DetectionResult,
  definite: AiStatus | null,
): InformationReason | null {
  if (IS_INFORMATION_ONLY[signal.kind]) return 'information_only';
  // Apart from the signature: a value that is no Marker is none in an invalid manifest either.
  if (indicatedStatus(signal, 'not_verified') === null) return 'not_a_marker';

  const indicated = indicatedStatus(signal, signature_state, ingredient_failure);
  if (indicated === null) return 'invalid_signature';
  return definite !== null && isDefinite(indicated) && indicated !== definite ? 'conflict' : null;
}

function isDefinite(status: DetectedStatus): status is 'generated' | 'edited' {
  return status === 'generated' || status === 'edited';
}
