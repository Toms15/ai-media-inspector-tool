import { expect, test } from 'vitest';
import { readDimensions } from '@imprinta/core';

/* The dimensions a file declares. Every file is generated here, and has no pixels. */

const file = (...parts: string[]): Uint8Array<ArrayBuffer> => Uint8Array.from(Buffer.from(parts.join(''), 'latin1'));

/** An unsigned big-endian integer of `length` bytes, as one character per byte. */
const integer = (value: number, length: number): string =>
  Array.from({ length }, (_, index) => String.fromCharCode(Math.floor(value / 256 ** (length - 1 - index)) % 256)).join('');
const littleEndian = (value: number, length: number): string => [...integer(value, length)].reverse().join('');

const png = (width: number, height: number, type = 'IHDR'): string =>
  `\x89PNG\r\n\x1a\n${integer(13, 4)}${type}${integer(width, 4)}${integer(height, 4)}\x08\x02\0\0\0`;

const segment = (type: number, body: string, length = body.length + 2): string =>
  `\xff${integer(type, 1)}${integer(length, 2)}${body}`;
const frame = (width: number, height: number, type = 0xc0): string =>
  segment(type, `\x08${integer(height, 2)}${integer(width, 2)}\x01\x01\x11\0`);
const jpeg = (...segments: string[]): string => `\xff\xd8${segments.join('')}`;
const SCAN = '\xff\xda';

const webp = (type: string, data: string, length = data.length): string =>
  `RIFF${littleEndian(12 + data.length, 4)}WEBP${type}${littleEndian(length, 4)}${data}`;
const extended = (width: number, height: number): string => `\0\0\0\0${littleEndian(width - 1, 3)}${littleEndian(height - 1, 3)}`;
const lossless = (width: number, height: number): string => `\x2f${littleEndian(width - 1 + (height - 1) * 2 ** 14, 4)}`;

const box = (type: string, body: string, length = 8 + body.length): string => `${integer(length, 4)}${type}${body}`;
const ispe = (width: number, height: number): string => box('ispe', `\0\0\0\0${integer(width, 4)}${integer(height, 4)}`);
const meta = (...properties: string[]): string => box('meta', `\0\0\0\0${box('iprp', box('ipco', properties.join('')))}`);
const heic = (...boxes: string[]): string => `${box('ftyp', 'heic\0\0\0\0mif1')}${boxes.join('')}`;

const SIZE = { width: 4032, height: 3024 };
const { width, height } = SIZE;

test.each([
  ['a PNG', png(width, height)],
  ['a JPEG', jpeg(frame(width, height), SCAN)],
  ['a progressive JPEG, after a preview in its EXIF, tables and fill bytes',
    jpeg(segment(0xe1, `Exif\0\0${jpeg(frame(160, 120))}`), segment(0xc4, 'tables'), '\xff\xff', frame(width, height, 0xc2), SCAN)],
  ['an extended WebP', webp('VP8X', extended(width, height))],
  ['a lossless WebP', webp('VP8L', lossless(width, height))],
  ['a lossy WebP, without its bits of scale', webp('VP8 ', `\0\0\0\x9d\x01\x2a${littleEndian(width + 0x4000, 2)}${littleEndian(height, 2)}`)],
  ['a HEIC with tiles and a preview: the largest', heic(meta(box('hvcC', 'x'), ispe(512, 512), ispe(width, height), ispe(320, 240)))],
  ['a HEIC with its boxes after the data, and a 64-bit length',
    heic(`${integer(1, 4)}mdat${integer(20, 8)}data`, meta(ispe(width, height)))],
])('are read from %s', async (_form, bytes) => {
  expect(await readDimensions(file(bytes))).toEqual(SIZE);
  expect(await readDimensions(new Blob([file(bytes)]))).toEqual(SIZE);
});

test.each([
  ['an empty file', ''],
  ['an SVG', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'],
  ['a GIF', 'GIF89a\x0a\0\x0a\0\0\0\0'],
  ['a PNG that does not start with its header', png(10, 10, 'tEXt')],
  ['a PNG cut in its header', png(10, 10).slice(0, 20)],
  ['a PNG of width 0', png(0, 10)],
  ['a JPEG that gives its height after the scan', jpeg(frame(10, 0), SCAN)],
  ['a JPEG with two frames', jpeg(frame(10, 10), frame(width, height), SCAN)],
  ['a JPEG with no scan', jpeg(frame(10, 10), '\xff\xd9')],
  // Browsers look for the next marker after these, and find the frame passed over here.
  ...[0x00, 0x02, 0xd8, 0xde, 0xf0].map((type) => [`a JPEG with a frame inside a segment FF ${type.toString(16)}`, jpeg(segment(type, frame(width, height)), frame(10, 10), SCAN)]),
  // These have no length, but WebKit passes over one.
  ...['\xff\x01', '\xff\xd0'].map((marker) => [`a JPEG with ${JSON.stringify(marker)} before the scan`, jpeg(marker, frame(10, 10), SCAN)]),
  ['a JPEG with a frame only after the scan', jpeg(SCAN, frame(10, 10))],
  ['a JPEG with a segment longer than the file', jpeg(segment(0xe1, 'x', 0xffff), frame(10, 10), SCAN)],
  ['a JPEG with a segment shorter than its own length', jpeg(segment(0xe1, '', 1), frame(10, 10), SCAN)],
  ['a JPEG with a frame cut short by its length', jpeg(segment(0xc0, '\x08\0\x0a\0\x0a', 4), SCAN)],
  ['a JPEG with other bytes between segments', jpeg('junk', frame(10, 10), SCAN)],
  ['a JPEG with too many segments', jpeg(segment(0xe0, '').repeat(1024), frame(10, 10), SCAN)],
  ['a WebP that does not start with a picture', webp('EXIF', extended(10, 10))],
  ['a WebP with a chunk too short for its dimensions', webp('VP8X', extended(10, 10), 6)],
  ['a WebP without the signature of its frame', webp('VP8L', '\0\0\0\0\0')],
  ['a HEIC with the letters of the property outside its boxes', heic(box('mdat', ispe(10, 10)), box('meta', `\0\0\0\0${ispe(10, 10)}`))],
  ['a HEIC with a property cut short', heic(meta(box('ispe', '\0\0\0\0\0\0')))],
  ['a HEIC with a box longer than its parent', heic(meta(box('ispe', '', 4000)))],
  ['a HEIC with a box shorter than its header', heic(meta(ispe(10, 10), box('free', '', 4)))],
  ['a HEIC with too many boxes', heic(meta(ispe(10, 10), box('free', '').repeat(4096)))],
  ['a HEIC with a box past the end of the file', heic(meta(ispe(10, 10)), box('mdat', '', 4000))],
  ['a sequence, whose frames have their own size', heic(meta(ispe(10, 10)), box('moov', ''))],
])('are not found in %s', async (_problem, bytes) => {
  expect(await readDimensions(file(bytes))).toBeNull();
});
