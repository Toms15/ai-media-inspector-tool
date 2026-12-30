import { expect, test } from 'vitest';
import { deriveVerdict, type Signal } from '@imprinta/core';

/*
 * What the corpus cannot show: it gives the status, not which Signal decided it
 * and with what confidence. The statuses themselves are checked in corpus.test.ts.
 */

const COMPOSITE = 'http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia';
const GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

const base = { confidence: 'high', scope: 'active' } as const;

/** The ladder of plugin ADR 0016, from the highest step, with the most confidence each step allows. */
const ladder: { signal: Signal; status: string; confidence: string }[] = [
  { signal: { ...base, kind: 'digital_source_type', value: COMPOSITE, container: 'c2pa' }, status: 'edited', confidence: 'high' },
  { signal: { ...base, kind: 'digital_source_type', value: COMPOSITE, container: 'xmp' }, status: 'edited', confidence: 'high' },
  { signal: { ...base, kind: 'digital_source_type', value: COMPOSITE, container: 'png_property' }, status: 'edited', confidence: 'medium' },
  { signal: { ...base, kind: 'aigc_label', value: 'generated', container: 'exif' }, status: 'generated', confidence: 'medium' },
  { signal: { ...base, kind: 'generation_parameters', value: 'parameters', container: 'png_text' }, status: 'generated', confidence: 'medium' },
  { signal: { ...base, kind: 'digital_source_type', value: GENERATED, container: 'c2pa', scope: 'component_of' }, status: 'edited', confidence: 'medium' },
  { signal: { ...base, kind: 'aigc_label', value: 'uncertain', container: 'xmp' }, status: 'review', confidence: 'low' },
  { signal: { ...base, kind: 'known_generator', value: 'Midjourney', container: 'exif' }, status: 'review', confidence: 'low' },
  { signal: { ...base, kind: 'ai_mention', value: 'Midjourney', container: 'xmp', field: 'title' }, status: 'review', confidence: 'low' },
];

test('each step of the ladder decides over every one below it, in any order', () => {
  ladder.forEach((step, index) => {
    const signals = ladder.slice(index).map(({ signal }) => signal);

    expect(deriveVerdict(signals, 'not_verified')).toEqual(step);
    expect(deriveVerdict(signals.toReversed(), 'not_verified')).toEqual(step);
  });
});

test('an invalid signature takes C2PA off the ladder and asks for a review when nothing else decides', () => {
  const [c2pa, xmp] = ladder.map(({ signal }) => signal) as [Signal, Signal];

  expect(deriveVerdict([c2pa, xmp], 'invalid')).toEqual({ status: 'edited', confidence: 'high', signal: xmp });
  expect(deriveVerdict([c2pa], 'invalid')).toEqual({ status: 'review', confidence: 'low', signal: null });
});

test('after an ingredient failure the Signal that would decide without it still decides, for a review', () => {
  const component: Signal = { ...base, kind: 'digital_source_type', value: GENERATED, container: 'c2pa', scope: 'component_of' };
  const parent: Signal = { ...component, scope: 'parent_of' };

  expect(deriveVerdict([component, parent], 'valid', true)).toEqual({ status: 'review', confidence: 'low', signal: parent });
});
