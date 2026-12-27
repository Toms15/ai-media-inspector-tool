// PROTOTYPE, throwaway: what the variants know of each image, all taken from its Detection result.
import type { DetectionResult } from '@imprinta/core';
import { errorText, isC2paOnline, printable, type Texts } from '@imprinta/report';
// Not exported by the package: a real page would need them to be.
import { c2paDeclaration, iptcDeclaration } from '../../../report/src/provenance.ts';
import { groupSignals } from '../../../report/src/signal-groups.ts';
import type { FoundFile } from '../files.ts';
import type { ScannedImage } from '../scan.ts';
import type { Words } from './words.ts';

export { c2paDeclaration, groupSignals, iptcDeclaration };

export interface Entry {
  readonly index: number;
  readonly image: ScannedImage;
  readonly result: DetectionResult;
  /** Without the name; empty for files chosen one by one. */
  readonly folder: string;
  readonly name: string;
  readonly file: FoundFile | null;
}

/** The images with the files they come from. Both lists are in the same order; some files are no images. */
export function entriesOf(images: readonly ScannedImage[], files: readonly FoundFile[]): Entry[] {
  let next = 0;
  return images.map((image, index) => {
    while (next < files.length && files[next]!.path !== image.path) next++;
    const slash = image.path.lastIndexOf('/');
    return {
      index,
      image,
      result: image.result,
      folder: printable(image.path.slice(0, Math.max(slash, 0))),
      name: printable(image.path.slice(slash + 1)),
      file: files[next++] ?? null,
    };
  });
}

export function declaresAi({ status }: DetectionResult): boolean {
  return status === 'generated' || status === 'edited';
}

/** Why an image has its status, in a few words. */
export function reasonOf(texts: Texts, { reasons }: Words, result: DetectionResult): string {
  const error = errorText(texts, result);
  if (result.status === 'error' && error !== null) return error;
  if (result.status === 'unsupported') return reasons.unsupported;
  const { deciding } = groupSignals(result);
  const isReview = result.status === 'review';
  switch (deciding?.kind) {
    case 'digital_source_type':
      if (deciding.scope !== 'active') return reasons.ingredient;
      if (isReview) return reasons.unclearSource;
      return deciding.container === 'c2pa' ? reasons.c2pa : reasons.iptc;
    case 'aigc_label':
      return isReview ? reasons.unclearAigc : reasons.aigc;
    case 'generation_parameters':
      return reasons.parameters;
    case 'iptc_ai_field':
      return reasons.iptcAi;
    case 'known_generator':
      return reasons.generator;
    case 'ai_mention':
      return reasons.mention;
  }
  if (isC2paOnline(result)) return texts.provenanceCounts.onlineFile;
  if (!result.c2pa.readable) return reasons.unreadableC2pa;
  if (result.skipped_text.length > 0) return reasons.skipped;
  if (result.c2pa.presence === 'embedded') return reasons.c2paPresent;
  return iptcDeclaration(result) === 'absent' ? reasons.nothing : reasons.iptcPresent;
}
