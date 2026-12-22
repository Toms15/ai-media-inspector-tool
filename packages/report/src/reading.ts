import type { DetectionResult } from '@ai-media-inspector/core';

/**
 * The part of a Detection result the counts and the list of files need. A file
 * that could not even be opened has one too, without having reached the core.
 */
export type Reading = Pick<DetectionResult, 'status' | 'error' | 'error_reason'>;
