import { trimAscii } from './text.ts';
import type { DetectedStatus } from './vocabulary.ts';

type AiStatus = Extract<DetectedStatus, 'generated' | 'edited' | 'review'>;

/** The Digital Source Types that are an AI Marker: IPTC's codes, and one that C2PA adds. */
export type AiSourceType =
  | 'trainedAlgorithmicMedia'
  | 'compositeWithTrainedAlgorithmicMedia'
  | 'compositeSynthetic'
  | 'composite'
  | 'virtualRecording'
  | 'trainedAlgorithmicData';

/** What each IPTC code indicates. No other one is an AI Marker, such as `digitalCapture` or `algorithmicMedia`. */
const IPTC_AI_CODES: Readonly<Record<Exclude<AiSourceType, 'trainedAlgorithmicData'>, AiStatus>> = {
  trainedAlgorithmicMedia: 'generated',
  compositeWithTrainedAlgorithmicMedia: 'edited',
  compositeSynthetic: 'edited',
  composite: 'review',
  virtualRecording: 'review',
};

const BY_LOWER_CASE: ReadonlyMap<string, keyof typeof IPTC_AI_CODES> = new Map(
  (Object.keys(IPTC_AI_CODES) as (keyof typeof IPTC_AI_CODES)[]).map((code) => [code.toLowerCase(), code]), // Its keys, by its type.
);

const IPTC_URI = /^https?:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/([^/]*)\/?$/;
const IPTC_QCODE = /^digsrctype:(.*)$/;

/** C2PA's own code, as a URI and in the bare form deprecated since C2PA 2.2. */
const C2PA_GENERATED = /^(?:https?:\/\/c2pa\.org\/digitalsourcetype\/trainedalgorithmicdata\/?|c2pa\.trainedalgorithmicdata)$/;

/**
 * The AI Marker a Digital Source Type value is, or null when it is none. It may
 * be a full URI, a QCode or a bare code; letter case does not matter, since no
 * two codes differ only by it.
 */
export function aiSourceType(value: string): AiSourceType | null {
  const normalized = trimAscii(value).toLowerCase();
  if (C2PA_GENERATED.test(normalized)) return 'trainedAlgorithmicData';

  const code = (IPTC_URI.exec(normalized) ?? IPTC_QCODE.exec(normalized))?.[1] ?? normalized;
  return BY_LOWER_CASE.get(code) ?? null;
}

/** The status a Digital Source Type value indicates, or null when it is not an AI Marker, which never means "not AI". */
export function classifyDigitalSourceType(value: string): AiStatus | null {
  const code = aiSourceType(value);
  if (code === null) return null;
  return code === 'trainedAlgorithmicData' ? 'generated' : IPTC_AI_CODES[code];
}
