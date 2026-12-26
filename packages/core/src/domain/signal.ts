import { cutUtf8 } from './text.ts';
import type { Confidence, Container, Scope, SignalKind } from './vocabulary.ts';

/** Longest Signal value kept, in UTF-8 bytes. */
const MAX_VALUE_LENGTH = 255;

interface SignalFacts {
  /** What was found. Never a prompt or other free text from the file. */
  readonly value: string;
  readonly container: Container;
  readonly confidence: Confidence;
  readonly scope: Scope;
}

/** One Marker found in one file. */
export type Signal =
  | (SignalFacts & { readonly kind: Exclude<SignalKind, 'ai_mention'> })
  | (SignalFacts & {
      readonly kind: 'ai_mention';
      /** Name of the free-text field the mention was found in. */
      readonly field: string;
    });

/** A Signal of any kind but `ai_mention`, its value cut to what may be kept. */
export function createSignal(
  kind: Exclude<SignalKind, 'ai_mention'>,
  value: string,
  container: Container,
  confidence: Confidence,
  scope: Scope = 'active',
): Signal {
  return { kind, value: cutUtf8(value, MAX_VALUE_LENGTH), container, confidence, scope };
}

/** An AI mention: an entry of the built-in lists and the field it was found in, never the text around it. */
export function createMention(entry: string, container: Container, field: string): Signal {
  return { kind: 'ai_mention', value: entry, container, confidence: 'low', scope: 'active', field };
}
