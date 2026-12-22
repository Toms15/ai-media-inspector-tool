import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { applySignatureOutcome, deriveVerdict, detect, type DetectionResult, type SignatureOutcome } from '@ai-media-inspector/core';
import { PENDING } from './pending.ts';

/*
 * The detector against the shared corpus of the plugin. The format of a case,
 * and what is compared, are in the corpus's own README.
 */

const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);
const rulesVersion = readFileSync(new URL('RULES_VERSION', corpus), 'utf8').trim();

/** The compared keys. The last two are written only when there are some. */
type Expected = Omit<
  DetectionResult,
  'ai_tools' | 'skipped_text' | 'error_reason' | 'detector_version' | 'rules_version'
> &
  Partial<Pick<DetectionResult, 'ai_tools' | 'skipped_text'>>;

interface CorpusCase {
  readonly name: string;
  readonly description: string;
  readonly image: URL;
  readonly expected: Expected;
  /** What a Signature verifier would have said, for the cases that assume it. */
  readonly assume?: SignatureOutcome;
}

const cases: CorpusCase[] = readdirSync(corpus, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.json'))
  .map((path) => {
    const json = new URL(path, corpus);
    const { file, description, assume, ...expected } = JSON.parse(readFileSync(json, 'utf8'));
    return { name: path.replace(/\.json$/, ''), description, image: new URL(file, json), expected, assume };
  });

/** The result with its lists sorted: their order is not part of the rules. */
function comparable(result: Expected): Expected {
  const sorted = <T>(items: readonly T[] = []): T[] =>
    items.toSorted((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1));
  return {
    ...result,
    signals: sorted(result.signals),
    ai_tools: sorted(result.ai_tools),
    skipped_text: sorted(result.skipped_text),
  };
}

function sortKey(item: unknown): string {
  return JSON.stringify(typeof item === 'object' && item !== null ? Object.entries(item).toSorted() : item);
}

test.each(cases.map((item) => [item.name, item] as const))('%s', async (name, { description, image, expected, assume }) => {
  const read = await detect(readFileSync(image));
  const { error_reason, detector_version, rules_version, ...actual } = assume ? applySignatureOutcome(read, assume) : read;

  expect(rules_version).toBe(rulesVersion);
  expect(detector_version).toMatch(/^\d+\.\d+\.\d+/);
  expect(error_reason === null).toBe(actual.error === null);

  if (PENDING.includes(name)) {
    expect(comparable(actual), 'This case passes: take it off the pending list').not.toStrictEqual(
      comparable(expected),
    );
  } else {
    expect(comparable(actual), description).toStrictEqual(comparable(expected));
  }
});

test('every pending case is in the corpus, once', () => {
  const names = new Set(cases.map(({ name }) => name));

  expect(PENDING.filter((name, index) => !names.has(name) || PENDING.indexOf(name) !== index)).toEqual([]);
});

// Covers the ladder before the detector can read every Signal: no case is pending here.
test('the Signals of every case give its status', () => {
  const derived = cases
    .filter(({ expected }) => expected.status !== 'unsupported' && expected.status !== 'error')
    .map(({ name, expected }) => ({
      name,
      status: deriveVerdict(expected.signals, expected.signature_state, expected.ingredient_failure).status,
    }));

  expect(derived).toEqual(
    derived.map(({ name }) => ({ name, status: cases.find((item) => item.name === name)?.expected.status })),
  );
});
