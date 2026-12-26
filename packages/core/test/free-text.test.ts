import { crc32 } from 'node:zlib';
import { expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

/* Rules and limits of the free text, and of the names looked for in it, that the corpus does not cover. Every file is generated here. */

const KIB = 1024;
const GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

type Data = string | Uint8Array;

/** Strings as UTF-8. */
const join = (...parts: Data[]): Buffer<ArrayBuffer> =>
  Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part) : part)));

const latin1 = (text: string): Buffer<ArrayBuffer> => Buffer.from(text, 'latin1');

const uint16 = (value: number): Buffer<ArrayBuffer> => Buffer.from([value >> 8, value & 0xff]);
const uint32 = (value: number): Buffer<ArrayBuffer> => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};

const chunk = (type: string, ...data: Data[]): Buffer<ArrayBuffer> => {
  const body = join(type, ...data);
  return join(uint32(body.length - 4), body, uint32(crc32(body)));
};
const png = (...chunks: Data[]): Buffer<ArrayBuffer> => join(latin1('\x89PNG\r\n\x1a\n'), ...chunks, chunk('IEND'));

const segment = (type: number, ...data: Data[]): Buffer<ArrayBuffer> => {
  const body = join(...data);
  return join(Buffer.from([0xff, type]), uint16(body.length + 2), body);
};
const jpeg = (...segments: Data[]): Buffer<ArrayBuffer> => join(latin1('\xff\xd8'), ...segments, latin1('\xff\xda'));

const packet = (content: string): string =>
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
  `xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:note="http://ns.adobe.com/xmp/note/">${content}</rdf:RDF>`;

const generated = packet(`<ext:DigitalSourceType>${GENERATED}</ext:DigitalSourceType>`);

/** A TIFF block with an empty directory, filled up to `length` bytes. */
const emptyTiff = (length: number): Buffer<ArrayBuffer> => join('MM\0\x2a\0\0\0\x08\0\0', Buffer.alloc(length - 10));

test('the free text of a PNG counts towards what may be read of it, up to 131,152 bytes of each', async () => {
  const exif = Array<Data>(8).fill(chunk('eXIf', emptyTiff(KIB * KIB - 1)));
  const read = (count: number, length: number) =>
    detect(png(...Array<Data>(count).fill(chunk('tEXt', 'Title\0', Buffer.alloc(length, ' '))), ...exif));

  expect(await read(32, 131_146)).toMatchObject({ status: 'error', error_reason: 'over_limit' });
  // One that is longer takes no more.
  expect(await read(31, 200 * KIB)).toMatchObject({ status: 'no_marker', error: null });
});

/** `data` cut into segments of up to 60,000 bytes, each with what `header` gives before its part. */
const split = (type: number, data: Buffer, header: (start: number, index: number) => Data): Buffer<ArrayBuffer>[] =>
  Array.from({ length: Math.ceil(data.length / 60_000) }, (_, index) => {
    const start = index * 60_000;
    return segment(type, header(start, index), data.subarray(start, start + 60_000));
  });

test('the first 32 comments of a JPEG count towards what may be read of it', async () => {
  const guid = 'A'.repeat(32);
  const naming = segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0', packet(`<note:HasExtendedXMP>${guid}</note:HasExtendedXMP>`));
  const exif = Array<Data>(72).fill(segment(0xe1, 'Exif\0\0', emptyTiff(65_000)));
  // A store that is read and then refused, since it does not fit what may be kept.
  const boxHeader = join(uint32(4 * KIB * KIB), 'jumb');
  const description = join(uint32(30), 'jumdc2pa\0\x11\0\x10', latin1('\x80\0\0\xaa\0\x38\x9b\x71'), '\x03c2pa\0');
  const box = join(description, Buffer.alloc(4 * KIB * KIB - 8 - description.length));
  const store = split(0xeb, box, (_start, index) => join('JP\0\x01', uint32(index + 1), boxHeader));
  const xmp = join(generated, Buffer.alloc(2.5 * KIB * KIB - generated.length, ' '));
  const extended = split(0xe1, xmp, (start) =>
    join('http://ns.adobe.com/xmp/extension/\0', guid, uint32(xmp.length), uint32(start)),
  );

  const comment = segment(0xfe, Buffer.alloc(65_000, ' '));
  const comments = Array<Data>(32).fill(comment);
  const empty = Array<Data>(32).fill(segment(0xfe));

  expect(await detect(jpeg(...comments, naming, ...exif, ...store, ...extended))).toMatchObject({ status: 'error' });
  // Later comments are not read, so the Extended XMP is.
  expect(await detect(jpeg(...empty, ...comments, naming, ...exif, ...store, ...extended))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: 'over_limit',
  });
});
