import { trimAscii } from './text.ts';
import type { DetectedStatus } from './vocabulary.ts';

type AiStatus = Extract<DetectedStatus, 'generated' | 'edited' | 'review'>;

/** The IPTC codes that are an AI Marker. No other one is, such as `digitalCapture` or `algorithmicMedia`. */
const IPTC_AI_CODES: ReadonlyMap<string, AiStatus> = new Map([
  ['trainedalgorithmicmedia', 'generated'],
  ['compositewithtrainedalgorithmicmedia', 'edited'],
  ['compositesynthetic', 'edited'],
  ['composite', 'review'],
  ['virtualrecording', 'review'],
]);

const IPTC_URI = /^https?:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/([^/]*)\/?$/;
const IPTC_QCODE = /^digsrctype:(.*)$/;

/** C2PA's own code, as a URI and in the bare form deprecated since C2PA 2.2. */
const C2PA_GENERATED = /^(?:https?:\/\/c2pa\.org\/digitalsourcetype\/trainedalgorithmicdata\/?|c2pa\.trainedalgorithmicdata)$/;

/**
 * The status a Digital Source Type value indicates, or null when it is not an
 * AI Marker, which never means "not AI". It may be a full URI, a QCode or a
 * bare code; letter case does not matter, since no two codes differ only by it.
 */
export function classifyDigitalSourceType(value: string): AiStatus | null {
  const normalized = trimAscii(value).toLowerCase();
  if (C2PA_GENERATED.test(normalized)) return 'generated';

  const code = (IPTC_URI.exec(normalized) ?? IPTC_QCODE.exec(normalized))?.[1] ?? normalized;
  return IPTC_AI_CODES.get(code) ?? null;
}
