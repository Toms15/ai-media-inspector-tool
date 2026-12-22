import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { RULES_VERSION } from '@ai-media-inspector/core';

const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);

test('the core follows the Rules version of the pinned corpus', async () => {
  const expected = await readFile(new URL('RULES_VERSION', corpus), 'utf8');

  expect(RULES_VERSION).toBe(expected.trim());
});
