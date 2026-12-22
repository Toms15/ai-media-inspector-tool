import { constants, crc32, deflateSync, gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

/* Limits and hostile bytes in PNG files that the corpus does not cover. Every file is generated here. */

const GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
const KIB = 1024;

const latin1 = (text: string): Buffer<ArrayBuffer> => Buffer.from(text, 'latin1');

const uint32 = (value: number): Buffer<ArrayBuffer> => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};

type Data = string | Uint8Array;

const join = (...parts: Data[]): Buffer<ArrayBuffer> =>
  Buffer.concat(parts.map((part) => (typeof part === 'string' ? latin1(part) : part)));

const chunk = (type: string, ...data: Data[]): Buffer<ArrayBuffer> => {
  const body = join(type, ...data);
  return join(uint32(body.length - 4), body, uint32(crc32(body)));
};

/** The chunk with its last CRC bit changed. */
const withBadCrc = (bytes: Buffer<ArrayBuffer>): Buffer<ArrayBuffer> => {
  const damaged = Buffer.from(bytes);
  damaged[damaged.length - 1] = (damaged.at(-1) ?? 0) ^ 1;
  return damaged;
};

const SIGNATURE = '\x89PNG\r\n\x1a\n';
const HEADER = chunk('IHDR', '\0\0\0\x01\0\0\0\x01\x08\0\0\0\0');
const END = chunk('IEND');

const png = (...chunks: Data[]): Buffer<ArrayBuffer> => join(SIGNATURE, HEADER, ...chunks, END);

const XMP_KEYWORD = 'XML:com.adobe.xmp\0';
const compressedXmp = (data: Data): Buffer<ArrayBuffer> => chunk('iTXt', XMP_KEYWORD, '\x01\0\0\0', data);
const software = (text: Data): Buffer<ArrayBuffer> => chunk('tEXt', 'Software\0', text);
const compressedSoftware = (data: Data): Buffer<ArrayBuffer> => chunk('zTXt', 'Software\0\0', data);

const packet = (attribute: string): string =>
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
  `xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" ${attribute}/></rdf:RDF>`;

const generatedPacket = packet(`ext:DigitalSourceType="${GENERATED}"`);
const generatedXmp = chunk('iTXt', XMP_KEYWORD, '\0\0\0\0', generatedPacket);

/** Bytes that barely compress, the same on every run. */
const noise = (length: number): Buffer<ArrayBuffer> => {
  let state = 1;
  return Buffer.from(Array.from({ length }, () => (state = (state * 48271) % 0x7fffffff) & 0xff));
};

test.each([
  ['tEXt', chunk('tEXt', XMP_KEYWORD, generatedPacket)],
  ['zTXt', chunk('zTXt', XMP_KEYWORD, '\0', deflateSync(generatedPacket))],
  ['iTXt, after a language and a translated keyword', chunk('iTXt', XMP_KEYWORD, '\0\0en\0XMP\0', generatedPacket)],
  ['iTXt whose compressed data is followed by other bytes', compressedXmp(join(deflateSync(generatedPacket), 'xy'))],
  ['iTXt with stored, not compressed, zlib data', compressedXmp(deflateSync(generatedPacket, { level: 0 }))],
])('XMP is read from %s', async (_form, xmp) => {
  expect(await detect(png(xmp))).toMatchObject({
    status: 'generated',
    signals: [{ kind: 'digital_source_type', value: GENERATED, container: 'xmp' }],
    error: null,
  });
});

const zlibData = deflateSync('GIMP 2.10');

test.each([
  ['without its checksum', zlibData.subarray(0, -4)],
  ['with a wrong checksum', withBadCrc(zlibData)],
  ['cut after its first byte', zlibData.subarray(0, 1)],
  ['that is empty', ''],
  ['with a false block type', '\x78\x9c\x07'],
  ['with a distance before its start', '\x78\x9c\x03\x02\0'],
  ['that needs a dictionary', deflateSync('GIMP 2.10', { dictionary: Buffer.from('GIMP') })],
  ['in the gzip format', gzipSync('GIMP 2.10')],
])('compressed text %s is damage, and gives nothing', async (_problem, data) => {
  expect(await detect(png(compressedSoftware(data)))).toMatchObject({
    status: 'error',
    error_reason: 'damaged_structure',
    tool: null,
  });
});

test('Software is read up to its cap, compressed or not', async () => {
  const atCap = 'a'.repeat(64 * KIB);

  for (const form of [software, (text: string) => compressedSoftware(deflateSync(text))]) {
    expect(await detect(png(form(atCap)))).toMatchObject({ status: 'no_marker', tool: 'a'.repeat(100) });
    expect(await detect(png(form(`${atCap}a`)))).toMatchObject({ status: 'error', error_reason: 'over_limit', tool: null });
  }
});

test('decompression stops at its cap, and never reaches damage far past it', async () => {
  // The flush ends the data at a whole byte; a block of the reserved type follows.
  const damagedAfter = (length: number): Buffer<ArrayBuffer> =>
    join(deflateSync(Buffer.alloc(length), { finishFlush: constants.Z_SYNC_FLUSH }), '\x07');
  const damaged = damagedAfter(8 * KIB * KIB);

  expect(await detect(png(compressedSoftware(damagedAfter(KIB))))).toMatchObject({ error_reason: 'damaged_structure' });
  expect(await detect(png(compressedSoftware(damaged)))).toMatchObject({ error_reason: 'over_limit' });
  expect(await detect(png(compressedXmp(damaged)))).toMatchObject({ error_reason: 'over_limit' });
});

test.each([
  ['a chunk length past the end of the file', join(uint32(100), 'IDAT'), 'damaged_structure'],
  ['a chunk length over the largest allowed', join(uint32(0xffffffff), 'IDAT'), 'damaged_structure'],
  ['a zTXt chunk that ends at its keyword', chunk('zTXt', 'Software\0'), 'damaged_structure'],
  ['an iTXt chunk that ends at its keyword', chunk('iTXt', XMP_KEYWORD), 'damaged_structure'],
  ['an iTXt chunk with an endless language tag', chunk('iTXt', XMP_KEYWORD, '\0\0en'), 'damaged_structure'],
  ['an eXIf chunk over its cap', chunk('eXIf', Buffer.alloc(KIB * KIB + 1)), 'over_limit'],
  ['an XMP chunk over its cap', chunk('tEXt', XMP_KEYWORD, Buffer.alloc(4 * KIB * KIB + 80)), 'over_limit'],
  ['too many texts', join(...Array.from({ length: 257 }, () => software('x'))), 'over_limit'],
  ['too much text', software(noise(64 * KIB)).toString('latin1').repeat(130), 'over_limit'],
  ['too many chunks', chunk('IDAT').toString('latin1').repeat(100_000), 'over_limit'],
])('after %s, only an AI Signal already read stands', async (_problem, rest, reason) => {
  expect(await detect(png(generatedXmp, rest))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: reason,
  });
  expect(await detect(png(rest))).toMatchObject({ status: 'error', error: 'failed', error_reason: reason });
});

test('a PNG cut at any byte is an error, and what was read before still stands', async () => {
  const image = png(generatedXmp, software('x'));
  const read = SIGNATURE.length + HEADER.length + generatedXmp.length;

  for (let length = 8; length < image.length; length++) {
    expect(await detect(image.subarray(0, length))).toMatchObject(
      length < read ? { status: 'error', signals: [] } : { status: 'generated', error: 'partial_read' },
    );
  }
});

/** A TIFF block with one ASCII value: Software. */
const exifWithSoftware = (text: string): Buffer<ArrayBuffer> =>
  join('MM\0\x2a', uint32(8), '\0\x01', '\x01\x31\0\x02', uint32(text.length), uint32(26), uint32(0), text);

test.each([
  ['a bad CRC', withBadCrc(generatedXmp)],
  ['a bad CRC and damaged compressed data', withBadCrc(compressedXmp('junk'))],
  ['EXIF and a bad CRC', withBadCrc(chunk('eXIf', exifWithSoftware('EXIF tool')))],
  ['no keyword', chunk('tEXt', 'Software')],
  ['a keyword that ends after 80 bytes', chunk('tEXt', 'k'.repeat(80), '\0')],
  ['a keyword in another letter case', chunk('tEXt', 'software\0other')],
  ['no data', chunk('iTXt')],
])('a chunk with %s is skipped, and is no damage', async (_problem, skipped) => {
  expect(await detect(png(skipped, software('GIMP')))).toMatchObject({
    status: 'no_marker',
    signals: [],
    tool: 'GIMP',
    error: null,
  });
});

test('the tool is the first software of XMP, then EXIF, then PNG text', async () => {
  const xmp = chunk('iTXt', XMP_KEYWORD, '\0\0\0\0', packet('xmp:CreatorTool="XMP tool"'));
  const exif = chunk('eXIf', exifWithSoftware('EXIF tool'));
  const tool = async (...chunks: Data[]): Promise<string | null> => (await detect(png(...chunks))).tool;

  expect(await tool(software('PNG tool'), exif, xmp)).toBe('XMP tool');
  expect(await tool(software('PNG tool'), exif)).toBe('EXIF tool');
  expect(await tool(software(' PNG tool\n'), software('other'))).toBe('PNG tool');
  // As in the plugin: a blank text still counts as the first one, and text is read as UTF-8.
  expect(await tool(software(' '), software('other'))).toBeNull();
  expect(await tool(software('caf\xe9'))).toBe('caf?');
});

test('image data is not read, and other text does not reach the result', async () => {
  const texts = ['parameters', 'prompt', 'Comment', 'Title', 'AIGC'].map((keyword) => chunk('tEXt', `${keyword}\0SECRET`));
  const image = new Blob([png(chunk('IDAT', noise(1024 * KIB)), ...texts, generatedXmp)]);
  let read = 0;
  const slice = image.slice.bind(image);
  image.slice = (start = 0, end = image.size) => {
    read += end - start;
    return slice(start, end);
  };
  const result = await detect(image);

  expect(result.signals).toContainEqual(expect.objectContaining({ kind: 'digital_source_type', value: GENERATED }));
  expect(JSON.stringify(result)).not.toContain('SECRET');
  expect(read).toBeLessThan(16 * KIB);
});

test('a Buffer is left as it was, also where its text is not UTF-8', async () => {
  const image = png(software('caf\xe9'), chunk('eXIf', exifWithSoftware('caf\xe9')), generatedXmp);
  const before = Uint8Array.from(image);

  expect(await detect(image)).toEqual(await detect(before.slice()));
  expect(image.equals(before)).toBe(true);
});
