import { expect, test } from 'vitest';
import type { Dimensions } from '@imprinta/core';
import { Thumbnails } from '@imprinta/report';

/** A PNG that declares these dimensions, and has no pixels. */
function png(width: number, height: number): Blob {
  const bytes = new Uint8Array(33);
  bytes.set(Buffer.from('\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR', 'latin1'));
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return new Blob([bytes]);
}

class Picture {
  isClosed = false;
  readonly width: number;
  constructor(width: number) {
    this.width = width;
  }
  close(): void {
    this.isClosed = true;
  }
}

/** Thumbnails whose decodes end when told to, each known by the width of its file. */
function setUp() {
  const decodes = new Map<number, { end: () => Picture; fail: () => void }>();
  const thumbnails = new Thumbnails((_file: Blob, { width }: Dimensions) => {
    return new Promise<Picture>((resolve, reject) => {
      decodes.set(width, {
        end: () => {
          const picture = new Picture(width);
          decodes.delete(width);
          resolve(picture);
          return picture;
        },
        fail: () => {
          decodes.delete(width);
          reject(new Error('Not a picture'));
        },
      });
    });
  });
  const got = new Map<number, Picture | null>();
  const ask = (width: number, height: number, blob = png(width, height)) => {
    const open = () => blob;
    return { open, takeBack: thumbnails.ask(open, (picture) => got.set(width, picture)) };
  };
  const decoding = () => [...decodes.keys()];
  const decode = async (width: number) => {
    await expect.poll(decoding).toContain(width);
    const found = decodes.get(width);
    if (!found) throw new Error('Not being decoded');
    return found;
  };
  return { thumbnails, got, ask, decoding, decode };
}

test('a picture over a limit, or that cannot be read or decoded, is not shown', async () => {
  const { got, ask, decoding, decode } = setUp();
  const heavy = png(103, 100);
  Object.defineProperty(heavy, 'size', { value: 100_000_001 });

  ask(8001, 6250);
  ask(1010, 100);
  ask(100, 1001);
  ask(103, 100, heavy);
  ask(104, 100, new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']));
  await expect.poll(() => [...got]).toEqual([[8001, null], [1010, null], [100, null], [103, null], [104, null]]);
  expect(decoding()).toEqual([]);

  ask(8000, 6250);
  (await decode(8000)).fail();
  // A phone's photo of 48 megapixels.
  ask(8064, 6048);
  (await decode(8064)).end();
  ask(1000, 100);
  const picture = (await decode(1000)).end();
  await expect.poll(() => got.get(1000)).toBe(picture);
  expect(got.get(8000)).toBeNull();
});

test('at most three are decoded at once, in order, and never one taken back in time', async () => {
  const { got, ask, decoding, decode } = setUp();
  ask(1, 1);
  const second = ask(2, 1);
  ask(3, 1);
  const fourth = ask(4, 1);
  ask(5, 1);
  await expect.poll(decoding).toEqual([1, 2, 3]);

  second.takeBack();
  fourth.takeBack();
  (await decode(2)).end();
  await expect.poll(decoding).toEqual([1, 3, 5]);
  // Started before it was taken back: kept, but given to nobody.
  expect(got.size).toBe(0);
});

test('those being decoded are within the limit of pixels together', async () => {
  const { ask, decoding, decode } = setUp();
  ask(6000, 6000);
  await expect.poll(decoding).toEqual([6000]);
  ask(5999, 6000);
  ask(100, 100);
  await expect.poll(decoding).toEqual([6000, 100]);
  (await decode(6000)).end();
  await expect.poll(decoding).toEqual([100, 5999]);
});

test('the last 200 used are kept, and every other one is closed', async () => {
  const pictures: Picture[] = [];
  const thumbnails = new Thumbnails(async (_file: Blob, { width }: Dimensions) => {
    const picture = new Picture(width);
    pictures.push(picture);
    return picture;
  });
  const files = Array.from({ length: 201 }, (_, index) => {
    const file = png(1000 + index, 1000);
    return () => file;
  });
  const closed = () => pictures.filter(({ isClosed }) => isClosed).length;
  const [first, ...others] = files;
  const last = others.pop();
  if (!first || !last) throw new Error('No files');

  let done = 0;
  for (const open of [first, ...others]) thumbnails.ask(open, () => done++);
  await expect.poll(() => done).toBe(200);
  expect(closed()).toBe(0);
  // Used again: the oldest is now another.
  expect(thumbnails.kept(first)?.width).toBe(1000);
  thumbnails.ask(last, () => done++);
  await expect.poll(() => done).toBe(201);
  expect(closed()).toBe(1);
  expect(thumbnails.kept(first)?.isClosed).toBe(false);

  thumbnails.clear();
  expect(closed()).toBe(201);
});

test('a decode that was forgotten counts for the limits until it ends, and its picture is closed', async () => {
  const { thumbnails, got, ask, decoding, decode } = setUp();
  ask(6000, 6000);
  const old = await decode(6000);
  thumbnails.clear();

  // The first waits for its pixels, and the last for its place.
  ask(5999, 6000);
  ask(1, 1);
  ask(2, 1);
  await expect.poll(decoding).toEqual([6000, 1]);
  const picture = old.end();
  await expect.poll(() => decoding().sort()).toEqual([1, 2, 5999]);
  expect(picture.isClosed).toBe(true);
  expect(got.size).toBe(0);
});
