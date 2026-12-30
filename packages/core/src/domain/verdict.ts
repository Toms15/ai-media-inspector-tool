import { classifyDigitalSourceType } from './digital-source-type.ts';
import type { Signal } from './signal.ts';
import type { Confidence, SignatureState } from './vocabulary.ts';

/** The statuses an AI Signal can give. */
export type AiStatus = 'generated' | 'edited' | 'review';

/** The status drawn from a file's Signals, with the Signal that decided it. */
export type Verdict =
  | { readonly status: 'no_marker'; readonly confidence: null; readonly signal: null }
  /** The Signal is null only when an invalid signature alone asks for the review. */
  | { readonly status: AiStatus; readonly confidence: Confidence; readonly signal: Signal | null };

/**
 * The precedence ladder of plugin ADR 0016, from the lowest step to the
 * highest. The highest step with an AI Signal decides.
 */
const LADDER = [
  'ai_mention',
  'known_generator',
  /** Also an uncertain AIGC label, so that its review cannot hide generation parameters. */
  'iptc_ai_field',
  'c2pa_ingredient',
  'generation_parameters',
  'aigc_label',
  'png_property_source_type',
  'xmp_source_type',
  'c2pa_active_source_type',
] as const;

type Step = (typeof LADDER)[number];

/** Within one step, the strongest status wins. */
const STRENGTH: Readonly<Record<AiStatus, number>> = { review: 1, edited: 2, generated: 3 };

const CONFIDENCE_ORDER: Readonly<Record<Confidence, number>> = { low: 1, medium: 2, high: 3 };

/** What one Signal gives on its own: its step, its status, and the most confidence the rule allows. */
interface Indication {
  readonly step: Step;
  readonly status: AiStatus;
  readonly cap: Confidence;
}

function ownIndication(signal: Signal): Indication | null {
  switch (signal.kind) {
    case 'digital_source_type': {
      const status = classifyDigitalSourceType(signal.value);
      if (!status) return null;
      if (signal.container === 'png_property') return { step: 'png_property_source_type', status, cap: 'medium' };
      return { step: signal.container === 'c2pa' ? 'c2pa_active_source_type' : 'xmp_source_type', status, cap: 'high' };
    }
    case 'aigc_label':
      return signal.value === 'generated'
        ? { step: 'aigc_label', status: 'generated', cap: 'medium' }
        : { step: 'iptc_ai_field', status: 'review', cap: 'low' };
    case 'generation_parameters':
      return { step: 'generation_parameters', status: 'generated', cap: 'medium' };
    case 'iptc_ai_field':
    case 'known_generator':
    case 'ai_mention':
      return { step: signal.kind, status: 'review', cap: 'low' };
    case 'iptc_ai_information':
    case 'ai_disclosure':
    case 'declared_watermark':
      return null;
  }
}

/**
 * An AI Signal in an ingredient describes an input, not the file: a parent
 * passes on its status, a component makes the file edited, and anything less
 * certain asks for a review. So does every ingredient after an ingredient
 * failure (plugin ADR 0015).
 */
function ingredientIndication(signal: Signal, own: Indication, ingredientFailure: boolean): Indication {
  const step = 'c2pa_ingredient';
  if (!ingredientFailure && own.status !== 'review') {
    if (signal.scope === 'parent_of') return { step, status: own.status, cap: 'medium' };
    if (signal.scope === 'component_of') return { step, status: 'edited', cap: 'medium' };
  }
  return { step, status: 'review', cap: 'low' };
}

/** What one Signal gives, or null when it is no AI Signal or does not count, as in a manifest with an `invalid` signature. */
function indicationOf(signal: Signal, signatureState: SignatureState, ingredientFailure: boolean): Indication | null {
  if (signatureState === 'invalid' && signal.container === 'c2pa') return null;

  const own = ownIndication(signal);
  return !own || signal.scope === 'active' ? own : ingredientIndication(signal, own, ingredientFailure);
}

/** The status one Signal gives on its own, or null when it does not indicate AI, which never means "not AI", or does not count. */
export function indicatedStatus(
  signal: Signal,
  signatureState: SignatureState,
  ingredientFailure = false,
): AiStatus | null {
  return indicationOf(signal, signatureState, ingredientFailure)?.status ?? null;
}

function outranks(candidate: Indication, best: Indication): boolean {
  if (candidate.step !== best.step) return LADDER.indexOf(candidate.step) > LADDER.indexOf(best.step);
  return STRENGTH[candidate.status] > STRENGTH[best.status];
}

/**
 * Draws the status from a file's Signals (plugin ADRs 0007, 0015 and 0016).
 * Only Signals that indicate AI compete, so a camera's `digitalCapture` cannot
 * mask an AI Marker. With an `invalid` signature C2PA Signals decide nothing:
 * the status is `review` unless a source outside C2PA gives more.
 */
export function deriveVerdict(
  signals: readonly Signal[],
  signatureState: SignatureState,
  ingredientFailure = false,
): Verdict {
  const invalid = signatureState === 'invalid';
  let best: (Indication & { readonly signal: Signal }) | null = null;

  // Ranked as without the ingredient failure, which changes what an ingredient gives and not which one decides.
  for (const signal of signals) {
    const indication = indicationOf(signal, signatureState, false);
    if (indication && (!best || outranks(indication, best))) best = { ...indication, signal };
  }

  if (invalid && (!best || best.status === 'review')) {
    return { status: 'review', confidence: 'low', signal: best?.signal ?? null };
  }
  if (!best) return { status: 'no_marker', confidence: null, signal: null };

  const { signal } = best;
  const { status, cap } = indicationOf(signal, signatureState, ingredientFailure) ?? best;
  const confidence = CONFIDENCE_ORDER[signal.confidence] < CONFIDENCE_ORDER[cap] ? signal.confidence : cap;
  return { status, confidence, signal };
}
