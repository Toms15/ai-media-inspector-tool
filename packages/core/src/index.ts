export { detect, DETECTOR_VERSION, RULES_VERSION, UNREADABLE } from './detection/detect.ts';
export { hasMoreItems } from './detection/strict-json.ts';
export { readDimensions } from './detection/dimensions.ts';
export type { C2paProvenance, DetectionResult, SkippedText } from './domain/detection-result.ts';
export type { Dimensions } from './domain/dimensions.ts';
export { aiSourceType, type AiSourceType } from './domain/digital-source-type.ts';
export { findRefusal, isAiSystemName, isDeclared, isMarkable, mark, type Declaration, type MarkOutcome, type Refused } from './marking/mark.ts';
export type { RefusalReason } from './marking/refusal.ts';
export { nextTask } from './next-task.ts';
export type { Signal } from './domain/signal.ts';
export { applySignatureOutcome, type SignatureOutcome } from './domain/signature.ts';
export { deriveVerdict, indicatedStatus, type AiStatus, type Verdict } from './domain/verdict.ts';
export type {
  Confidence,
  Container,
  DetectedStatus,
  ErrorKind,
  ErrorReason,
  Scope,
  SignalKind,
  SignatureState,
} from './domain/vocabulary.ts';
