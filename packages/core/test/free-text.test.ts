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
const comment = (text: Data): Buffer<ArrayBuffer> => segment(0xfe, text);
const jpeg = (...segments: Data[]): Buffer<ArrayBuffer> => join(latin1('\xff\xd8'), ...segments, latin1('\xff\xda'));

const packet = (content: string): string =>
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
  'xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:note="http://ns.adobe.com/xmp/note/" ' +
  'xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" xmlns:tiff="http://ns.adobe.com/tiff/1.0/" ' +
  `xmlns:exif="http://ns.adobe.com/exif/1.0/">${content}</rdf:RDF>`;
const xmp = (content: string): Buffer<ArrayBuffer> => segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0', packet(content));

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
  const naming = xmp(`<note:HasExtendedXMP>${guid}</note:HasExtendedXMP>`);
  const exif = Array<Data>(72).fill(segment(0xe1, 'Exif\0\0', emptyTiff(65_000)));
  // A store that is read and then refused, since it does not fit what may be kept.
  const boxHeader = join(uint32(4 * KIB * KIB), 'jumb');
  const description = join(uint32(30), 'jumdc2pa\0\x11\0\x10', latin1('\x80\0\0\xaa\0\x38\x9b\x71'), '\x03c2pa\0');
  const box = join(description, Buffer.alloc(4 * KIB * KIB - 8 - description.length));
  const store = split(0xeb, box, (_start, index) => join('JP\0\x01', uint32(index + 1), boxHeader));
  const padded = join(generated, Buffer.alloc(2.5 * KIB * KIB - generated.length, ' '));
  const extended = split(0xe1, padded, (start) =>
    join('http://ns.adobe.com/xmp/extension/\0', guid, uint32(padded.length), uint32(start)),
  );

  const comments = Array<Data>(32).fill(comment(Buffer.alloc(65_000, ' ')));
  const empty = Array<Data>(32).fill(comment(''));

  expect(await detect(jpeg(...comments, naming, ...exif, ...store, ...extended))).toMatchObject({ status: 'error' });
  // Later comments are not read, so the Extended XMP is.
  expect(await detect(jpeg(...empty, ...comments, naming, ...exif, ...store, ...extended))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: 'over_limit',
  });
});

const ASCII = 2;
const SHORT = 3;
const UNDEFINED = 7;

interface ExifEntry {
  readonly tag: number;
  readonly value: Data;
  readonly type?: number;
}

/** A big-endian TIFF block with a first directory and an Exif directory. */
const tiff = (main: readonly ExifEntry[], exif: readonly ExifEntry[] = []): Buffer<ArrayBuffer> => {
  const exifStart = 8 + 2 + 12 * (main.length + 1) + 4;
  let end = exifStart + 2 + 12 * exif.length + 4;
  const values: Data[] = [];
  const directory = (entries: readonly ExifEntry[], ...more: Data[]): Buffer<ArrayBuffer> => {
    const written = entries.map(({ tag, value, type = ASCII }) => {
      const bytes = join(value);
      const head = join(uint16(tag), uint16(type), uint32(bytes.length));
      if (bytes.length <= 4) return join(head, bytes, Buffer.alloc(4 - bytes.length));
      values.push(bytes);
      end += bytes.length;
      return join(head, uint32(end - bytes.length));
    });
    return join(uint16(entries.length + more.length), ...written, ...more, uint32(0));
  };
  const pointer = join(uint16(0x8769), uint16(4), uint32(1), uint32(exifStart));
  return join('MM\0\x2a', uint32(8), directory(main, pointer), directory(exif), ...values);
};

const IMAGE_DESCRIPTION = 0x010e;
const DOCUMENT_NAME = 0x010d;
const XP_TITLE = 0x9c9b;
const USER_COMMENT = 0x9286;

/** IPTC datasets, each a record, a number and a value. */
const iptc = (...datasets: (readonly [record: number, number: number, value: Data])[]): Buffer<ArrayBuffer> => {
  const iim = join(
    ...datasets.map(([record, number, value]) => {
      const bytes = join(value);
      return join(Buffer.from([0x1c, record, number]), uint16(bytes.length), bytes);
    }),
  );
  return segment(0xed, 'Photoshop 3.0\x008BIM\x04\x04\0\0', uint32(iim.length), iim, iim.length % 2 ? '\0' : '');
};

/** The mentions of a file, as "container field: entry". */
const mentionsIn = async (file: Uint8Array): Promise<string[]> =>
  (await detect(file)).signals.flatMap((signal) =>
    signal.kind === 'ai_mention' ? [`${signal.container} ${signal.field}: ${signal.value}`] : [],
  );

test.each([
  ['OpenAI DALL-E 3', ['DALL-E']],
  ['OpenAI GPT-4o', ['OpenAI']],
  ['Midjourney, Runway', ['Midjourney']],
  ['STABLE DIFFU\u017fION', ['Stable Diffusion']],
  ['Gro\u212a 4', ['Grok']],
  ['Midjourneys', []],
  ['Midjourney2', []],
  ['LeonardoXAi', []],
  ['\u00e9Midjourney', []],
  ['2Midjourney', []],
  [`${'x '.repeat(507)}Midjourney`, ['Midjourney']],
  [`x${'x '.repeat(507)}Midjourney`, []],
])('a software value names one AI tool, by whole words of its first 1024 bytes: %.40s', async (software, tools) => {
  expect((await detect(jpeg(iptc([2, 65, software])))).ai_tools).toEqual(tools);
});

test('a software value gives one Signal in each container it is in, and the AI tools are sorted', async () => {
  const software = xmp('<tiff:Software>Midjourney</tiff:Software>');
  const { signals, ai_tools } = await detect(jpeg(software, software, iptc([2, 65, 'ChatGPT'], [2, 65, 'Midjourney'])));

  expect(signals.map(({ container, value }) => `${container}: ${value}`)).toEqual([
    'xmp: Midjourney',
    'iptc: ChatGPT',
    'iptc: Midjourney',
  ]);
  expect(ai_tools).toEqual(['ChatGPT', 'Midjourney']);
});

const NBSP = '\u00a0';

test.each<[text: Data, entries: string[]]>([
  // Whole words, in any letter case.
  ['remade with AI', []],
  ['made with AIs', []],
  ['made with AI\u00e9', []],
  ['_MADE With ai_', ['made with AI']],
  // A space stands for up to 16 characters of white space or hyphens.
  ['made\u2011with\n-AI', ['made with AI']],
  [`made${' '.repeat(16)}with AI`, ['made with AI']],
  [`made${' '.repeat(17)}with AI`, []],
  ['DALL\u2011E', ['DALL-E']],
  ['creata con l\u2019IA', ["creata con l'IA"]],
  // A person's name.
  ['made by Ai Weiwei', []],
  ['made by Ai weiwei', ['made by AI']],
  ['made by AI Weiwei', ['made by AI']],
  ["creata dall'Ai Weiwei", []],
  // Negations, right before the phrase and on its line.
  ['not made with AI', []],
  ['non-AI generated', []],
  ["wasn't made with AI", []],
  ['isn\u2019t made with AI', []],
  ['non \u00e8 stata generata con IA', []],
  ['not a a a made with AI', []],
  ['not a a a a made with AI', ['made with AI']],
  ['not - made with AI', ['made with AI']],
  ['not\nmade with AI', ['made with AI']],
  ['not, made with AI', ['made with AI']],
  ['knot made with AI', ['made with AI']],
  ['not made with AI but made with AI', ['made with AI']],
  ['not Midjourney', ['Midjourney']],
  // A repeated phrase counts once, and the search goes on.
  ['made with AI, made with AI, edited with AI', ['made with AI', 'edited with AI']],
  // The negation is looked for in the 64 bytes before the phrase.
  [`not${' '.repeat(61)}made with AI`, []],
  [`not${' '.repeat(62)}made with AI`, ['made with AI']],
  [`not${NBSP.repeat(30)}made with AI`, []],
  [`not${NBSP.repeat(31)}made with AI`, ['made with AI']],
  [`not${'\u2003'.repeat(21)}made with AI`, ['made with AI']],
  // A character cut at the end is not read as Latin-1, where it would lengthen the last word.
  [latin1('made with AI\xc3'), ['made with AI']],
  [latin1('made with AI\xe2\x80'), ['made with AI']],
  [latin1('made with AI\xf0\x9f\x98'), ['made with AI']],
])('mentions in %j', async (text, entries) => {
  expect(await mentionsIn(jpeg(comment(text)))).toEqual(entries.map((entry) => `jpeg_comment Comment: ${entry}`));
});

test('a mention keeps the entry and the field, and nothing of the text around it', async () => {
  const result = await detect(jpeg(comment('Jane Roe: MADE  with ai, in midjourney')));

  const mention = { kind: 'ai_mention', container: 'jpeg_comment', confidence: 'low', scope: 'active', field: 'Comment' };
  expect(result).toMatchObject({ status: 'review', ai_tools: ['Midjourney'], tool: null });
  expect(result.signals).toEqual([
    { ...mention, value: 'Midjourney' },
    { ...mention, value: 'made with AI' },
  ]);
  expect(JSON.stringify(result)).not.toContain('Jane');
});

test('every free-text field is searched, each under its name', async () => {
  const fields = ['dc:description', 'dc:title', 'photoshop:Headline', 'photoshop:Credit', 'photoshop:Instructions'];
  const inXmp = [...fields, 'tiff:ImageDescription', 'exif:UserComment'].map(
    (name) => `<${name}><rdf:Alt><rdf:li>x</rdf:li><rdf:li>ChatGPT</rdf:li></rdf:Alt></${name}>`,
  );
  const wide = Buffer.from('ChatGPT', 'utf16le');
  const inExif = tiff(
    [
      { tag: DOCUMENT_NAME, value: 'ChatGPT' },
      { tag: IMAGE_DESCRIPTION, value: 'ChatGPT' },
      { tag: XP_TITLE, value: wide, type: 1 },
      { tag: 0x9c9c, value: wide, type: 1 },
      { tag: 0x9c9f, value: wide, type: 1 },
    ],
    [{ tag: USER_COMMENT, value: 'ASCII\0\0\0ChatGPT', type: UNDEFINED }],
  );
  const inIptc = [5, 40, 105, 110, 120].map((number) => [2, number, 'ChatGPT'] as const);

  const files = [jpeg(xmp(inXmp.join(''))), jpeg(segment(0xe1, 'Exif\0\0', inExif)), jpeg(iptc(...inIptc, [1, 5, 'Midjourney']))];
  expect((await Promise.all(files.map(mentionsIn))).map((found) => found.map((mention) => mention.split(':')[0]))).toEqual([
    [...fields, 'tiff:ImageDescription', 'exif:UserComment'].map((name) => `xmp ${name.split(':')[1]}`),
    ['UserComment', 'ImageDescription', 'DocumentName', 'XPTitle', 'XPComment', 'XPSubject'].map((name) => `exif ${name}`),
    ['ObjectName', 'SpecialInstructions', 'Headline', 'Credit', 'Caption'].map((name) => `iptc ${name}`),
  ]);
});

test('NULs that end a text do not hide that its last character is cut', async () => {
  const cut = latin1('made with AI\xc3\0');
  const exif = tiff(
    [{ tag: IMAGE_DESCRIPTION, value: cut }],
    [{ tag: USER_COMMENT, value: join('ASCII\0\0\0', cut), type: UNDEFINED }],
  );

  expect(await mentionsIn(jpeg(segment(0xe1, 'Exif\0\0', exif), iptc([2, 120, cut])))).toEqual([
    'exif UserComment: made with AI',
    'exif ImageDescription: made with AI',
    'iptc Caption: made with AI',
  ]);
});

test.each<[name: string, userComment: string, kind: string]>([
  ['generation parameters', 'made with AI\nSteps: 20, Seed: 1', 'generation_parameters'],
  ['an AIGC label', '{"AIGC":{"Label":"1","ContentProducer":"made with AI"}}', 'aigc_label'],
])('EXIF text read as %s is not searched as free text, nor skipped', async (_name, userComment, kind) => {
  const exif = tiff(
    [{ tag: IMAGE_DESCRIPTION, value: 'prompt:{"text":"made with AI"}' }],
    [{ tag: USER_COMMENT, value: join('ASCII\0\0\0', userComment), type: UNDEFINED }],
  );
  const { signals, skipped_text } = await detect(jpeg(segment(0xe1, 'Exif\0\0', exif)));

  expect(new Set(signals.map((signal) => signal.kind))).toEqual(new Set(['generation_parameters', kind]));
  expect(skipped_text).toEqual([]);
});

test('EXIF text of a type that is not text is skipped, and no error', async () => {
  const value = uint16(1);
  const exif = tiff([{ tag: IMAGE_DESCRIPTION, value, type: SHORT }], [{ tag: USER_COMMENT, value, type: SHORT }]);

  expect(await detect(jpeg(segment(0xe1, 'Exif\0\0', exif)))).toMatchObject({
    status: 'no_marker',
    error: null,
    skipped_text: [
      { container: 'exif', field: 'UserComment' },
      { container: 'exif', field: 'ImageDescription' },
    ],
  });
});

test('of two faults in an EXIF block, the one met first is reported', async () => {
  // The document name points outside the block, and the Exif directory, read after it, has too many entries.
  const block = join('MM\0\x2a', uint32(8), uint16(2), uint16(DOCUMENT_NAME), uint16(ASCII), uint32(9), uint32(0xffff));
  const pointer = join(uint16(0x8769), uint16(4), uint32(1), uint32(38));
  const exif = join(block, pointer, uint32(0), uint16(1025));

  expect(await detect(jpeg(segment(0xe1, 'Exif\0\0', exif)))).toMatchObject({ status: 'error', error_reason: 'damaged_exif' });
});

test('texts past the 32nd are skipped, and their field is listed once', async () => {
  const { signals, skipped_text } = await detect(
    jpeg(...Array<Data>(31).fill(comment('x')), comment('ChatGPT'), ...Array<Data>(2).fill(comment('Midjourney'))),
  );

  expect(signals.map(({ value }) => value)).toEqual(['ChatGPT']);
  expect(skipped_text).toEqual([{ container: 'jpeg_comment', field: 'Comment' }]);
});

test('64 KiB of a text are searched, counted in UTF-8', async () => {
  const phrase = 'made with AI';
  const title = (before: number) =>
    png(chunk('iTXt', 'XML:com.adobe.xmp\0\0\0\0\0', packet(`<dc:title>${'-'.repeat(before)}${phrase}</dc:title>`)));
  expect(await mentionsIn(title(64 * KIB - phrase.length))).toEqual([`xmp title: ${phrase}`]);
  expect(await mentionsIn(title(64 * KIB - phrase.length + 1))).toEqual([]);

  // 3 bytes in UTF-8 for 2 in UTF-16; then 1 for 2, so that only the bytes stored are too many.
  const windows = (text: string) => png(chunk('eXIf', tiff([{ tag: XP_TITLE, value: Buffer.from(text, 'utf16le'), type: 1 }])));
  expect(await mentionsIn(windows(`${'\u3042'.repeat(20_000)} ${phrase}`))).toEqual([`exif XPTitle: ${phrase}`]);
  expect(await mentionsIn(windows(`${'\u3042'.repeat(22_000)} ${phrase}`))).toEqual([]);
  expect(await mentionsIn(windows(`${' '.repeat(32 * KIB)}${phrase}`))).toEqual([]);
});

test('2 MiB of free text are searched in a file, and the fields that do not fit are skipped', async () => {
  // A UserComment longer than 64 KiB counts as 64 KiB, which takes the last bytes.
  const userComment = join('ASCII\0\0\0ChatGPT', Buffer.alloc(100 * KIB, ' '));
  const exif = tiff([{ tag: IMAGE_DESCRIPTION, value: 'x' }], [{ tag: USER_COMMENT, value: userComment, type: UNDEFINED }]);
  const texts = Array<Data>(31).fill(chunk('tEXt', 'Title\0', Buffer.alloc(64 * KIB, ' ')));
  const { status, error, signals, skipped_text } = await detect(png(...texts, chunk('eXIf', exif)));

  expect({ status, error }).toEqual({ status: 'review', error: null });
  expect(signals.map(({ value }) => value)).toEqual(['ChatGPT']);
  expect(skipped_text).toEqual([{ container: 'exif', field: 'ImageDescription' }]);
});

test('16 mentions are kept from a file', async () => {
  const verbs = ['generat', 'creat', 'modificat'].flatMap((verb) => ['a', 'o', 'e', 'i'].map((ending) => `${verb}${ending} con IA`));
  const phrases = [...verbs, 'made by AI', 'made with AI', 'AI generated', 'edited with AI', 'created by AI'];

  expect((await detect(jpeg(comment(phrases.join('; '))))).signals.map(({ value }) => value)).toEqual(phrases.slice(0, 16));
});
