import type { DetectedStatus, DetectionResult } from '@imprinta/core';
import { combinationOf, isC2paOnline, type ProvenanceCombination } from './provenance.ts';

/** Images per Detected status. */
type StatusCounts = Readonly<Record<DetectedStatus, number>>;

/** The counts of a Scan that has read nothing yet, in the order a Report shows them. */
const NO_IMAGES: StatusCounts = {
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
function countStatus(counts: StatusCounts, status: DetectedStatus): StatusCounts {
  return { ...counts, [status]: counts[status] + 1 };
}

/** Most AI tools the command lists. */
const TOP_TOOLS = 10;

/** What the images of a Scan are counted by. Its size does not grow with them: the names of AI tools come from the core's own lists. */
export interface Counts {
  readonly statuses: StatusCounts;
  /** Images per Provenance combination. One where neither standard was found, and that was not read in full or has a Digital Source Type, or an XMP packet, that was skipped, is in none. */
  readonly provenance: Readonly<Record<ProvenanceCombination, number>>;
  /** Images whose only C2PA is a Remote manifest reference: a part of those counted in `provenance`. */
  readonly c2paOnline: number;
  /** Images per AI tool their metadata mentions. */
  readonly tools: ReadonlyMap<string, number>;
}

/** The counts of a Scan that has read nothing yet. */
export const NO_COUNTS: Counts = {
  statuses: NO_IMAGES,
  provenance: { iptc_and_c2pa: 0, iptc_only: 0, c2pa_only: 0, neither: 0 },
  c2paOnline: 0,
  tools: new Map(),
};

/** Every Provenance combination, in the order a Report shows them. */
export const PROVENANCE_COMBINATIONS = Object.keys(NO_COUNTS.provenance) as readonly ProvenanceCombination[]; // Its keys, by its type.

/** `counts` with one more image. */
export function countImage(counts: Counts, result: DetectionResult): Counts {
  const combination = combinationOf(result);
  const { provenance } = counts;
  let { tools } = counts;
  if (result.ai_tools.length > 0) {
    const more = new Map(tools);
    for (const tool of result.ai_tools) more.set(tool, (more.get(tool) ?? 0) + 1);
    tools = more;
  }
  return {
    statuses: countStatus(counts.statuses, result.status),
    provenance: combination ? { ...provenance, [combination]: provenance[combination] + 1 } : provenance,
    c2paOnline: counts.c2paOnline + (isC2paOnline(result) ? 1 : 0),
    tools,
  };
}

/** Every AI tool mentioned with its images, those mentioned in most first: equal ones by name, whatever the letter case. */
export function toolsByImages({ tools }: Counts): readonly (readonly [tool: string, images: number])[] {
  const byName = (a: string, b: string) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1);
  return [...tools].sort(([a, m], [b, n]) => n - m || byName(a, b));
}

/** The first of `toolsByImages`, at most TOP_TOOLS. */
export function topTools(counts: Counts): readonly (readonly [tool: string, images: number])[] {
  return toolsByImages(counts).slice(0, TOP_TOOLS);
}
