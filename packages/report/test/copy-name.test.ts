import { expect, test } from 'vitest';
import { downloadedCopyName } from '@imprinta/report';

test.each([
  ['photo.jpg', 'photo-ai.jpg'],
  ['a.b.jpg', 'a.b-ai.jpg'],
  ['photo', 'photo-ai'],
  ['photo.', 'photo-ai'],
  ['.photo', 'photo-ai'],
  ['<Sea>: 50%\u202E?.png', '_Sea__ 50___-ai.png'],
])('the copy of %j is saved as %j, a name that no browser changes', (name, saved) => {
  expect(downloadedCopyName(name)).toBe(saved);
});
