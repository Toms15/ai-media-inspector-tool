import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { detect } from '@imprinta/core';
import { groupImages, imageReasons, TEXTS } from '@imprinta/report';

const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);

/** The files of the corpus by the group they belong to, in the order of the page. */
const EXPECTED = {
  'look: review': ['jpeg/iptc-ai-system.jpg', 'jpeg/iptc-ai-system-tool.jpg'],
  'look: online': ['jpeg/remote-reference.jpg', 'png/remote-reference.png'],
  // Content Credentials that cannot be read, then skipped metadata.
  'look: partly_read': ['png/c2pa-cabx-bad-crc.png', 'png/mention-unreadable-text.png'],
  'look: error': ['jpeg/c2pa-segment-missing.jpg'],
  'declared: Adobe Firefly': ['png/c2pa-software-agent-firefly-v1.png', 'png/c2pa-software-agent-firefly-v1.png'],
  'declared: OpenAI': ['png/c2pa-software-agent-openai.png'],
  // What was not read of an image that declares AI does not move it.
  'declared: c2pa': ['png/c2pa-compressed-ingredient.png'],
  'declared: iptc': ['jpeg/xmp-generated.jpg', 'jpeg/xmp-edited.jpg', 'jpeg/c2pa-damaged-store-xmp-after.jpg'],
  'declared: parameters': ['jpeg/exif-usercomment-a1111.jpg', 'jpeg/mention-false-offset.jpg'],
  'declared: aigc': ['jpeg/aigc-usercomment.jpg'],
  'rest: no_marker': ['jpeg/no-metadata.jpg', 'jpeg/c2pa-camera-capture.jpg'],
  'rest: unsupported': ['other/gif.gif'],
};

async function imagesOf(files: readonly string[]) {
  return Promise.all(
    files.map(async (file) => ({ file, result: await detect(new Blob([await readFile(new URL(file, corpus))])) })),
  );
}

test('each image is in the first group that applies, and in no other', async () => {
  const images = await imagesOf(Object.values(EXPECTED).flat().reverse());
  const groups = groupImages(images).map((group) => [
    `${group.section}: ${group.id === 'tools' ? group.tools.join(' + ') : group.id}`,
    group.images.map(({ file }) => file),
  ]);
  expect(groups).toEqual(Object.entries(EXPECTED).map(([group, files]) => [group, [...files].reverse()]));
});

test('the reasons of an image say why it has its status, then what was not read of it', async () => {
  const reasons = (await imagesOf([
    'jpeg/c2pa-damaged-store-xmp-after.jpg',
    'jpeg/mention-false-offset.jpg',
    'jpeg/remote-reference.jpg',
    'jpeg/c2pa-segment-missing.jpg',
    'jpeg/c2pa-camera-capture.jpg',
    'jpeg/no-metadata.jpg',
  ])).map(({ result }) => imageReasons(TEXTS.en, result));
  expect(reasons).toEqual([
    ['The IPTC field says so', 'Partial read: The C2PA manifest store is corrupt.'],
    ['It holds the settings of an AI generator', 'Part of its metadata could not be read'],
    ['Content Credentials only online, not read.'],
    ['The C2PA manifest store is corrupt.'],
    ['C2PA: Present, does not declare AI'],
    ['Neither IPTC nor C2PA'],
  ]);
});
