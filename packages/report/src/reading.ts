import type { DetectionResult } from '@ai-media-inspector/core';

/** The part of a Detection result the counts and the list of files need. */
export type Reading = Pick<DetectionResult, 'status' | 'error' | 'error_reason'>;
