import type { DetectionResult, Signal } from '@imprinta/core';
import { c2paDeclaration, iptcDeclaration, isC2paOnline } from './provenance.ts';
import { groupSignals } from './signal-groups.ts';
import { errorText, type Texts } from './texts.ts';

/**
 * Why an image has its status, in a few words, and then what was not read of it:
 * for a list of images, where `imageDetails` would be too much. No text of the
 * file is in it.
 */
export function imageReasons(texts: Texts, result: DetectionResult): readonly string[] {
  const { reasons } = texts.page;
  if (result.status === 'unsupported') return [reasons.unsupported];

  const { deciding } = groupSignals(result);
  const found = [
    deciding && decidingReason(texts, deciding, result),
    errorText(texts, result),
    // What damaged them is said already.
    isC2paOnline(result) ? texts.provenanceCounts.onlineFile : result.c2pa.readable || result.error !== null ? null : reasons.unreadableC2pa,
    result.skipped_text.length > 0 ? reasons.skipped : null,
  ].filter((reason) => reason !== null);
  if (found.length > 0) return found;

  // No marker, in a file read in full: what is there all the same.
  const present = ([['IPTC', iptcDeclaration(result)], ['C2PA', c2paDeclaration(result)]] as const).filter(([, says]) => says !== 'absent');
  return present.length > 0 ? present.map(([standard, says]) => `${standard}: ${texts.declarations[says]}`) : [texts.provenanceCounts.combinations.neither];
}

function decidingReason({ page: { reasons } }: Texts, { kind, container, scope }: Signal, { status }: DetectionResult): string | null {
  if (scope !== 'active') return reasons.ingredient;
  const isReview = status === 'review';
  switch (kind) {
    case 'digital_source_type':
      if (isReview) return reasons.unclearSource;
      return container === 'c2pa' ? reasons.c2pa : reasons.iptc;
    case 'aigc_label':
      return isReview ? reasons.unclearAigc : reasons.aigc;
    case 'generation_parameters':
      return reasons.parameters;
    case 'iptc_ai_field':
      return reasons.iptcAiField;
    case 'known_generator':
      return reasons.generator;
    case 'ai_mention':
      return reasons.mention;
    case 'iptc_ai_information':
    case 'ai_disclosure':
    case 'declared_watermark':
      return null; // They never decide.
  }
}
