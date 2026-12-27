import type { DetectionResult } from '@imprinta/core';
import { isC2paOnline } from './provenance.ts';
import { groupSignals } from './signal-groups.ts';

/*
 * The images of a Report by what a person has to do with them: what the page
 * shows after a Scan. A group never adds to a Detected status, and the ones of
 * `rest` never mean "not AI".
 */

/** What a person has to look at, what declares AI, and the rest: in the order a Report shows them. */
export type SectionId = 'look' | 'declared' | 'rest';

/** The groups that have a text of their own, by section and in the order a Report shows them. */
const GROUPS = {
  look: ['review', 'online', 'partly_read', 'error'],
  declared: ['c2pa', 'iptc', 'parameters', 'aigc'],
  rest: ['no_marker', 'unsupported'],
} as const satisfies Readonly<Record<SectionId, readonly string[]>>;

export type GroupId = (typeof GROUPS)[SectionId][number];

/** The one place of an image. */
type Place =
  | { readonly section: SectionId; readonly id: GroupId }
  /** Images that declare AI and name these AI tools, which are at least one. */
  | { readonly section: 'declared'; readonly id: 'tools'; readonly tools: readonly string[] };

export type ImageGroup<Image> = Place & {
  /** Its own among the groups of a Report. */
  readonly key: string;
  /** At least one, in the order they were given. */
  readonly images: readonly Image[];
};

/** Where an image goes: the first place that applies. */
function placeOf(result: DetectionResult): Place {
  const { status, ai_tools: tools, c2pa, skipped_text: skipped } = result;
  switch (status) {
    case 'generated':
    case 'edited':
      return tools.length > 0 ? { section: 'declared', id: 'tools', tools } : { section: 'declared', id: declaredBy(result) };
    case 'review':
    case 'error':
      return { section: 'look', id: status };
    case 'unsupported':
      return { section: 'rest', id: status };
    case 'no_marker':
      if (isC2paOnline(result)) return { section: 'look', id: 'online' };
      return !c2pa.readable || skipped.length > 0 ? { section: 'look', id: 'partly_read' } : { section: 'rest', id: status };
  }
}

/** What gives an image the status `generated` or `edited`. */
function declaredBy(result: DetectionResult): (typeof GROUPS)['declared'][number] {
  const { deciding } = groupSignals(result);
  if (deciding?.container === 'c2pa') return 'c2pa';
  if (deciding?.kind === 'aigc_label') return 'aigc';
  return deciding?.kind === 'generation_parameters' ? 'parameters' : 'iptc';
}

/**
 * Every image in exactly one group, without the groups that are empty. Those of
 * AI tools come first among what declares AI, the largest before the others.
 */
export function groupImages<Image extends { readonly result: DetectionResult }>(images: readonly Image[]): readonly ImageGroup<Image>[] {
  const groups = new Map<string, Place & { readonly key: string; readonly images: Image[] }>();
  for (const image of images) {
    const place = placeOf(image.result);
    const key = place.id === 'tools' ? `tools: ${place.tools.join(', ')}` : place.id;
    const group = groups.get(key);
    if (group) group.images.push(image);
    else groups.set(key, { ...place, key, images: [image] });
  }

  const ofTools = [...groups.values()]
    .filter(({ id }) => id === 'tools')
    .sort((a, b) => b.images.length - a.images.length || (a.key.toLowerCase() < b.key.toLowerCase() ? -1 : 1));
  const others = (section: SectionId) => GROUPS[section].map((id) => groups.get(id)).filter((group) => group !== undefined);
  return [...others('look'), ...ofTools, ...others('declared'), ...others('rest')];
}
