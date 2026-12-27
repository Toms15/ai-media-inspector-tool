import type { DetectedStatus, DetectionResult } from '@imprinta/core';
import { combinationOf, isC2paOnline, type ProvenanceCombination, type Texts } from '@imprinta/report';

/**
 * What the images can be filtered by beside the status and the AI tool. Those
 * with C2PA only online are a part of those with C2PA; `unknown` are those in no
 * combination.
 */
export type ProvenanceChoice = ProvenanceCombination | 'c2pa_online' | 'unknown';

/** What the images shown have; null for any. */
export interface Filters {
  readonly status: DetectedStatus | null;
  readonly provenance: ProvenanceChoice | null;
  readonly tool: string | null;
}

export const NO_FILTERS: Filters = { status: null, provenance: null, tool: null };

/** Whether every filter lets an image through. */
export function isChosen({ status, provenance, tool }: Filters, result: DetectionResult): boolean {
  if (status !== null && result.status !== status) return false;
  if (tool !== null && !result.ai_tools.includes(tool)) return false;
  if (provenance === null) return true;
  return provenance === 'c2pa_online' ? isC2paOnline(result) : (combinationOf(result) ?? 'unknown') === provenance;
}

export function provenanceName(texts: Texts, provenance: ProvenanceChoice): string {
  if (provenance === 'c2pa_online') return texts.page.onlineOnly;
  return provenance === 'unknown' ? `IPTC/C2PA: ${texts.provenance.notKnown}` : texts.provenanceCounts.combinations[provenance];
}

/** The filters that are on, with their names. */
export function activeFilters(texts: Texts, { status, provenance, tool }: Filters): readonly (readonly [keyof Filters, string])[] {
  const active: (readonly [keyof Filters, string])[] = [];
  if (status !== null) active.push(['status', texts.statuses[status]]);
  if (provenance !== null) active.push(['provenance', provenanceName(texts, provenance)]);
  if (tool !== null) active.push(['tool', tool]);
  return active;
}
