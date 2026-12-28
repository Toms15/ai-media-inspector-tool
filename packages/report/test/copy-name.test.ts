import { expect, test } from 'vitest';
import { downloadedCopyName } from '@imprinta/report';

test.each([
  ['photo.jpg', 'photo-ai.jpg'],
  ['a.b.jpg', 'a.b-ai.jpg'],
  ['photo', 'photo-ai'],
  ['photo.', 'photo-ai'],
  ['.photo', 'photo-ai'],
  ['海\u3000空  1.jpg', '海\u3000空 1-ai.jpg'],
  ['<Sea>: 50%\u202E?.png', '_Sea__ 50___-ai.png'],
])('the copy of %j is saved as %j, without what browsers are known to change', (name, saved) => {
  expect(downloadedCopyName(name)).toBe(saved);
});
