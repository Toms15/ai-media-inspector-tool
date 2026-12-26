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

const rawProfile = (name: string, length: number, ...hex: Data[]): Buffer<ArrayBuffer> =>
  chunk('tEXt', `Raw profile type ${name}\0\n${name}\n${length}\n`, ...hex);

const packet = (attribute: string): string =>
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
  `xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" ${attribute}/></rdf:RDF>`;

const generatedPacket = packet(`ext:DigitalSourceType="${GENERATED}"`);
const generatedXmp = chunk('iTXt', XMP_KEYWORD, '\0\0\0\0', generatedPacket);

/** The text with spaces after it, up to `length` bytes. */
const padded = (text: string, length: number): Buffer<ArrayBuffer> => {
  const bytes = Buffer.alloc(length, ' ');
  bytes.write(text);
  return bytes;
};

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
  ['too many chunks', chunk('IDAT').toString('latin1').repeat(100_000), 'over_limit'],
])('%s stops the walk: only an AI Signal already read stands', async (_problem, rest, reason) => {
  expect(await detect(png(generatedXmp, rest))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: reason,
  });
  expect(await detect(png(rest, generatedXmp))).toMatchObject({ status: 'error', error: 'failed', error_reason: reason });
});

test.each([
  ['a zTXt chunk that ends at its keyword', chunk('zTXt', 'Software\0'), 'damaged_structure'],
  ['an iTXt chunk that ends at its keyword', chunk('iTXt', XMP_KEYWORD), 'damaged_structure'],
  ['an iTXt chunk with an endless language tag', chunk('iTXt', XMP_KEYWORD, '\0\0en'), 'damaged_structure'],
  ['an eXIf chunk over its cap', chunk('eXIf', Buffer.alloc(KIB * KIB + 1)), 'over_limit'],
  ['a caBX chunk over its cap', chunk('caBX', Buffer.alloc(4 * KIB * KIB + 1)), 'over_limit'],
  ['an XMP chunk over its cap', chunk('tEXt', XMP_KEYWORD, Buffer.alloc(4 * KIB * KIB + 80)), 'over_limit'],
])('%s spoils only itself: an AI Signal after it stands', async (problem, damaged, reason) => {
  expect(await detect(png(damaged, generatedXmp))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: reason,
    c2pa: problem.includes('caBX') ? { presence: 'embedded', readable: false } : { presence: 'none' },
  });
  expect(await detect(png(damaged))).toMatchObject({ status: 'error', error: 'failed', error_reason: reason });
});

test('of several damaged chunks, the first one is reported', async () => {
  const corrupt = compressedSoftware('junk');
  const overCap = chunk('eXIf', Buffer.alloc(KIB * KIB + 1));
  // A false image resource is found only once the walk ends.
  const falseResource = rawProfile('8bim', 12, latin1('8BIM\x04\x04\0\0\0\0\0\x01').toString('hex'));
  const reason = async (...chunks: Data[]) => (await detect(png(...chunks))).error_reason;

  expect(await reason(corrupt, overCap, falseResource)).toBe('damaged_structure');
  expect(await reason(falseResource, overCap, corrupt)).toBe('over_limit');
  expect(await reason(falseResource, compressedXmp(deflateSync('<a>')))).toBe('damaged_iptc');
  expect(await reason(falseResource, rawProfile('iptc', 1, '78'))).toBe('damaged_iptc');
  expect(await reason(rawProfile('iptc', 1, '78'), falseResource)).toBe('damaged_structure');
  expect(await reason(overCap, join(uint32(100), 'IDAT'))).toBe('over_limit');
});

test.each([
  ['too many texts', join(...Array.from({ length: 257 }, () => software('x'))), 'over_limit'],
  ['too much text', software(noise(64 * KIB)).toString('latin1').repeat(130), 'over_limit'],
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
  ['the AIGC keyword in another letter case', chunk('tEXt', 'aigc\0{"AIGC":{"Label":1}}')],
  ['no data', chunk('iTXt')],
])('a chunk with %s is skipped, and is no damage', async (_problem, skipped) => {
  expect(await detect(png(skipped, software('GIMP')))).toMatchObject({
    status: 'no_marker',
    signals: [],
    tool: 'GIMP',
    error: null,
  });
});

test('the length of an XMP comment is counted in UTF-8 bytes, not characters', async () => {
  // 256 KiB less one byte, in characters of 3 bytes.
  const text = '\u540d'.repeat(87381);
  const read = (comment: string) =>
    detect(png(compressedXmp(deflateSync(Buffer.from(`${generatedPacket}<!--${comment}-->`)))));

  expect(await read(`${text}a`)).toMatchObject({ status: 'generated', error: null });
  expect(await read(`${text}aa`)).toMatchObject({ status: 'error', signals: [], error_reason: 'over_limit' });
});

test('the tool is the first software of XMP, then EXIF, then PNG text', async () => {
  const xmp = chunk('iTXt', XMP_KEYWORD, '\0\0\0\0', packet('xmp:CreatorTool="XMP tool"'));
  const exif = chunk('eXIf', exifWithSoftware('EXIF tool'));
  const tool = async (...chunks: Data[]): Promise<string | null> => (await detect(png(...chunks))).tool;

  expect(await tool(software('PNG tool'), exif, xmp)).toBe('XMP tool');
  expect(await tool(software('PNG tool'), exif)).toBe('EXIF tool');
  expect(await tool(software(' PNG tool\n'), software('other'))).toBe('PNG tool');
});

test('a Software longer than what is decoded of it is still trimmed and compared whole', async () => {
  const long = 'x'.repeat(1019);
  const signals = async (...texts: string[]) => (await detect(png(...texts.map(software)))).signals;

  expect(await signals(`Grok ${long}1`, `Grok ${long}2`, `Grok ${long}2`)).toHaveLength(2);
  // The same text in Latin-1 and in UTF-8, where the last letter is past what is decoded.
  expect(await signals(`Grok \xe9${long}\xe9`, `Grok \xc3\xa9${long}\xc3\xa9`)).toHaveLength(1);
  // There, a byte that is not UTF-8 is not the letter it stands for.
  expect(await signals(`Grok \xc3\xa9${long}\xe9`, `Grok \xe9${long}\xe9`)).toHaveLength(2);
  // A no-break space is not blank, as in the plugin.
  expect(await detect(png(software(`${' '.repeat(2000)}caf\xe9\xa0`)))).toMatchObject({ tool: 'caf\u00e9\u00a0' });
});

/** The fields a file's generation parameters were found in. */
const parametersIn = async (...chunks: Data[]): Promise<string[]> => {
  const result = await detect(png(...chunks));
  expect(JSON.stringify(result)).not.toContain('SECRET');
  return result.signals.filter(({ kind }) => kind === 'generation_parameters').map(({ value }) => value);
};

const compressed = (keyword: string, data: Data): Buffer<ArrayBuffer> => chunk('zTXt', `${keyword}\0\0`, data);
const cut = (data: Buffer<ArrayBuffer>): Buffer<ArrayBuffer> => data.subarray(0, -20);
const NOVELAI = '{"steps":28,"seed":1,"prompt":"SECRET, a cat in the rain"}';

test.each([
  ['parameters cut past their head', compressed('parameters', deflateSync(noise(KIB)).subarray(0, -500)), 'parameters'],
  ['parameters with a bad CRC', withBadCrc(chunk('tEXt', 'parameters\0SECRET')), 'parameters'],
  ['a graph after white space', chunk('iTXt', 'workflow\0\0\0\0\0', ' \n{SECRET'), 'workflow'],
  ['a seed switch at the end of the head', chunk('tEXt', 'dream\0', 'a'.repeat(60), ' -S1'), 'dream'],
])('generation parameters are read from %s, and are no damage', async (_form, text, keyword) => {
  expect(await parametersIn(text)).toEqual([keyword]);
  expect(await detect(png(text))).toMatchObject({ status: 'generated', error: null });
});

test.each([
  ['blank parameters', chunk('tEXt', 'parameters\0 \n\0')],
  ['a seed switch past the head', chunk('tEXt', 'Dream\0', 'a'.repeat(61), ' -S1')],
  ['a seed switch in the middle of a word', chunk('tEXt', 'Dream\0a cat-S1')],
  ['a keyword in another letter case', chunk('tEXt', 'Parameters\0SECRET')],
])('a PNG with %s has no generation parameters, and is no damage', async (_form, text) => {
  expect(await detect(png(text))).toMatchObject({ status: 'no_marker', signals: [], error: null });
});

test.each([
  ['without their checksum', deflateSync('Steps: 20').subarray(0, -4)],
  ['cut mid-stream', cut(deflateSync('SECRET, a cat in the rain'))],
])('compressed generation parameters %s still count, and are damage', async (_problem, data) => {
  const image = compressed('parameters', data);
  expect(await parametersIn(image)).toEqual(['parameters']);
  expect(await detect(png(image))).toMatchObject({ error: 'partial_read', error_reason: 'damaged_structure' });
});

test.each([
  ['no compressed data', compressed('parameters', '')],
  ['corrupt compressed data', compressed('parameters', '\x78\x9c\x07')],
  ['no compression method', chunk('zTXt', 'prompt\0')],
  ['an endless language tag', chunk('iTXt', 'workflow\0\0\0en')],
])('%s under a keyword of generation parameters is damage', async (_problem, text) => {
  const reason = { error_reason: 'damaged_structure' };
  expect(await detect(png(text))).toMatchObject({ ...reason, status: 'error', error: 'failed' });
  expect(await detect(png(generatedXmp, text))).toMatchObject({ ...reason, status: 'generated', error: 'partial_read' });
});

test.each([
  ['whole', chunk('tEXt', 'Comment\0', NOVELAI), true],
  ['cut mid-stream', compressed('Comment', cut(deflateSync(NOVELAI))), true],
  ['over the cap, not compressed', chunk('tEXt', 'Comment\0', NOVELAI, 'x'.repeat(200 * KIB)), true],
  ['with its seed past the cap', chunk('tEXt', 'Comment\0{"steps":28,"p":"', 'x'.repeat(64 * KIB), '","seed":1}'), false],
  ['in lower case', chunk('tEXt', 'comment\0', NOVELAI), false],
  ['with a bad CRC', withBadCrc(chunk('tEXt', 'Comment\0', NOVELAI)), false],
  ['with corrupt compressed data', compressed('Comment', '\x78\x9c\x07'), false],
  ['without its header fields', chunk('zTXt', 'Comment\0'), false],
  ['after 32 other texts', join(...Array.from({ length: 32 }, () => chunk('tEXt', 'TITLE\0x')), chunk('tEXt', 'Comment\0', NOVELAI)), false],
])("NovelAI's Comment %s is no damage", async (_form, comment, counts) => {
  expect(await parametersIn(comment, software('NovelAI\n'))).toEqual(counts ? ['Comment'] : []);
  expect(await parametersIn(comment, software('NovelAI 4'))).toEqual([]);
  expect(await parametersIn(comment, chunk('eXIf', exifWithSoftware('NovelAI')))).toEqual([]);
  expect(await detect(png(comment, software('NovelAI')))).toMatchObject({ error: null });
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

test('an uncompressed raw profile is read up to its cap on the decoded bytes', async () => {
  const profile = (length: number) => rawProfile('xmp', length, padded(generatedPacket, length).toString('hex'));

  expect(await detect(png(profile(4 * KIB * KIB)))).toMatchObject({ status: 'generated', error: null });
  expect(await detect(png(profile(4 * KIB * KIB + 1)))).toMatchObject({ status: 'error', error_reason: 'over_limit' });
});

test('a raw profile longer than what may be read is refused by its length, and uses up nothing', async () => {
  const profile = rawProfile('iptc', 1, Buffer.alloc(12 * KIB * KIB, '0'));
  // As long as XMP may be: it no longer fits once any piece of the profile has been read.
  const xmp = chunk('iTXt', XMP_KEYWORD, '\0\0\0\0', padded(generatedPacket, 4 * KIB * KIB));

  expect(await detect(png(profile, xmp))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: 'over_limit',
  });
});

test('of an iptc raw profile without image resources, the IIM block is read', async () => {
  const program = join('\x1c\x02\x41\0\x04', 'GIMP').toString('hex');

  expect(await detect(png(rawProfile('iptc', 9, program)))).toMatchObject({ tool: 'GIMP', error: null });
  expect(await detect(png(withBadCrc(rawProfile('iptc', 9, 'zz'))))).toMatchObject({ tool: null, error: null });
});

test('a false image resource in one raw profile leaves the IPTC of the next one', async () => {
  const falseResource = rawProfile('8bim', 12, latin1('8BIM\x04\x04\0\0\0\0\0\x01').toString('hex'));
  const program = rawProfile('iptc', 9, join('\x1c\x02\x41\0\x04', 'GIMP').toString('hex'));

  expect(await detect(png(falseResource, program))).toMatchObject({ tool: 'GIMP', error_reason: 'damaged_iptc' });
});

const compressedProfile = (name: string, data: Data): Buffer<ArrayBuffer> => chunk('zTXt', `Raw profile type ${name}\0\0`, data);

const xmpProfile = (spaces: number): Buffer<ArrayBuffer> => {
  const { length } = generatedPacket;
  return compressedProfile('xmp', deflateSync(`\nxmp\n${length}\n${latin1(generatedPacket).toString('hex')}${' '.repeat(spaces)}`));
};

test('white space at the end of a compressed raw profile is accepted up to its cap', async () => {
  const most = Math.floor(generatedPacket.length / 16) + 64;

  expect(await detect(png(xmpProfile(most)))).toMatchObject({ status: 'generated', error: null });
  expect(await detect(png(xmpProfile(most + 1)))).toMatchObject({ status: 'error', error_reason: 'damaged_structure' });
});

test('a corrupt raw profile counts as the most its bytes could have inflated to', async () => {
  // It inflates to 16 of the 32 MiB before the corrupt block.
  const digits = join('\niptc\n8388608\n', Buffer.alloc(16 * KIB * KIB, '0'));
  const corrupt = compressedProfile('iptc', join(deflateSync(digits, { finishFlush: constants.Z_SYNC_FLUSH }), '\x07'));

  expect(await detect(png(corrupt, xmpProfile(0)))).toMatchObject({ status: 'generated', error: 'partial_read' });
  expect(await detect(png(corrupt, corrupt, xmpProfile(0)))).toMatchObject({ status: 'error', signals: [] });
});

test('image resources are counted over all the raw profiles, damaged ones included, and the cap is reported before their damage', async () => {
  const empty = '8BIM\x03\xed\0\0\0\0\0\0';
  const resources = (text: string) => rawProfile('8bim', text.length, latin1(text).toString('hex'));
  const falseAfter = (sound: number) => resources(`${empty.repeat(sound)}8BIM\x04\x04\0\0\0\0\0\x01`);
  const program = resources('8BIM\x04\x04\0\0\0\0\0\x09\x1c\x02\x41\0\x04GIMP\0');
  const block = rawProfile('iptc', 9, latin1('\x1c\x02\x41\0\x04GIMP').toString('hex'));

  expect(await detect(png(falseAfter(4094), program))).toMatchObject({ error_reason: 'damaged_iptc', tool: 'GIMP' });
  expect(await detect(png(block, falseAfter(4095), program))).toMatchObject({ error_reason: 'over_limit', tool: null });
  // Damage met in the chunks, before the profiles are split, still comes first.
  expect(await detect(png(rawProfile('iptc', 1, 'zz'), falseAfter(4096)))).toMatchObject({ error_reason: 'damaged_structure' });
});

test.each(['PHUT', 'DCSR', 'AgHg', 'MeSa'])('an iptc raw profile that starts with a resource signed %s is read as image resources', async (signature) => {
  const resources = `${signature}\x03\xed\0\0\0\0\0\x008BIM\x04\x04\0\0\0\0\0\x09\x1c\x02\x41\0\x04GIMP\0`;

  expect(await detect(png(rawProfile('iptc', resources.length, latin1(resources).toString('hex'))))).toMatchObject({
    tool: 'GIMP',
    error: null,
  });
});

test.each([
  ['a Photoshop header', 'Photoshop 3.0\x008BIM\x04\x04\0\0\0\0\0\0', 'damaged_structure'],
  ['a cut signature', '8BI', 'damaged_structure'],
  ['zeros, then a dataset', '\0\x1c\x02\x41\0\x01x', 'damaged_structure'],
  ['only zeros', '\0'.repeat(20), null],
  ['nothing', '', null],
  ['a signature alone', '8BIM', null],
  ['the marker of a dataset alone', '\x1c', null],
])('an iptc raw profile that holds %s leaves the next one', async (_start, data, reason) => {
  const profile = rawProfile('iptc', data.length, latin1(data).toString('hex'));
  const next = rawProfile('8bim', 9, latin1('\x1c\x02\x41\0\x04GIMP').toString('hex'));

  expect(await detect(png(profile, next))).toMatchObject({ tool: 'GIMP', error_reason: reason });
});

const property = (keyword: string, text: Data): Buffer<ArrayBuffer> => chunk('tEXt', `${keyword}\0`, text);

test('a property chunk is compared trimmed and whole, and read as Latin-1 when it is not UTF-8', async () => {
  const sourceType = (text: string) => property('Iptc4xmpExt:DigitalSourceType', text);
  const long = 'x'.repeat(2 * KIB);
  const { signals, ai_tools } = await detect(
    png(
      ...[' \xe9', '\xc3\xa9\n', `${long}1`, `${long}2`].map(sourceType),
      property('tiff:Software', `Grok ${long}1`),
      property('tiff:Software', `Grok ${long}2`),
      property('Iptc4xmpExt:AISystemUsed', 'Grok, DALL\xb7E'),
      // White space at the end does not hide that the last character of a free text is cut.
      property('photoshop:Headline', 'Midjourney\xc3 '),
    ),
  );

  expect(signals.flatMap(({ kind, value }) => (kind === 'digital_source_type' ? [value] : []))).toEqual([
    '\u00e9',
    'x'.repeat(255),
    'x'.repeat(255),
  ]);
  expect(signals.filter(({ kind }) => kind === 'known_generator')).toHaveLength(2);
  expect(ai_tools).toEqual(['DALL-E', 'Grok', 'Midjourney']);
});

test('each software property gives its Signal, and a prompt or a system version names no AI tool', async () => {
  const { signals, ai_tools } = await detect(
    png(
      property('xmp:CreatorTool', 'Grok 1'),
      property('tiff:Software', 'Grok 2'),
      property('Iptc4xmpExt:AIPromptInformation', 'in the style of Midjourney'),
      property('Iptc4xmpExt:AISystemVersionUsed', 'FLUX 1'),
    ),
  );

  expect(signals.flatMap(({ kind, value }) => (kind === 'known_generator' ? [value] : []))).toEqual(['Grok 1', 'Grok 2']);
  expect(ai_tools).toEqual(['Grok']);
});

test('property chunks come after PNG text, wherever they are in the file', async () => {
  const phrases = ['a', 'o', 'e', 'i'].flatMap((end) => ['generat', 'creat', 'modificat'].map((verb) => `${verb}${end} con IA`));
  const { signals, tool } = await detect(
    png(
      property('xmp:CreatorTool', 'NovelAI'),
      property('photoshop:Credit', [...phrases, 'made by AI', 'made with AI', 'AI generated', 'edited with AI'].join('; ')),
      chunk('tEXt', 'Title\0ChatGPT'),
      chunk('tEXt', 'Comment\0', NOVELAI),
      software('GIMP'),
    ),
  );

  expect(tool).toBe('GIMP');
  // Of the 16 mentions kept the title's is the first, and no Comment is NovelAI's without its own Software.
  expect(signals.map(({ kind }) => kind)).toEqual(['known_generator', ...Array<string>(16).fill('ai_mention')]);
  expect(signals[1]).toMatchObject({ value: 'ChatGPT', container: 'png_text' });
});

test('every property chunk counts towards the text searched in a file, whatever it holds', async () => {
  const blank = Array<Data>(32).fill(property('Iptc4xmpExt:AIPromptInformation', Buffer.alloc(64 * KIB, ' ')));
  const credit = chunk('tEXt', XMP_KEYWORD, packet('xmlns:p="http://ns.adobe.com/photoshop/1.0/" p:Credit="ChatGPT"'));

  expect(await detect(png(...blank, credit))).toMatchObject({
    status: 'no_marker',
    skipped_text: [{ container: 'xmp', field: 'Credit' }],
  });
});
