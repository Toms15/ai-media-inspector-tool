import type { DetectedStatus } from '@ai-media-inspector/core';

/** Images per Detected status. */
export type StatusCounts = Readonly<Record<DetectedStatus, number>>;

/** The counts of a Scan that has read nothing yet, in the order a Report shows them. */
export const NO_IMAGES: StatusCounts = {
  generated: 0,
  edited: 0,
  review: 0,
  no_marker: 0,
  unsupported: 0,
  error: 0,
};

/** Every Detected status, in the order a Report shows them. */
export const DETECTED_STATUSES = Object.keys(NO_IMAGES) as readonly DetectedStatus[]; // Its keys, by its type.

/** Whether a person should look at an image with each status. */
const NEEDS_A_LOOK: Readonly<Record<DetectedStatus, boolean>> = {
  generated: true,
  edited: true,
  review: true,
  no_marker: false,
  unsupported: false,
  error: true,
};

/** Whether a person should look at an image with this status. False never means "not AI". */
export function needsALook(status: DetectedStatus): boolean {
  return NEEDS_A_LOOK[status];
}

/** `counts` with one more image. */
export function countStatus(counts: StatusCounts, status: DetectedStatus): StatusCounts {
  return { ...counts, [status]: counts[status] + 1 };
}
