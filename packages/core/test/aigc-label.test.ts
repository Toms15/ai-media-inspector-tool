import { constants, crc32, deflateSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

/* Rules and limits of the AIGC label that the corpus does not cover. Every file is generated here. */

const CAP = 64 * 1024;

type Data = string | Uint8Array;

/** Strings as UTF-8. */
const join = (...parts: Data[]): Buffer<ArrayBuffer> =>
  Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part) : part)));

const uint32 = (value: number): Buffer<ArrayBuffer> => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};

const chunk = (type: string, ...data: Data[]): Buffer<ArrayBuffer> => {
  const body = join(type, ...data);
  return join(uint32(body.length - 4), body, uint32(crc32(body)));
};

const png = (...chunks: Data[]): Buffer<ArrayBuffer> =>
  join(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), ...chunks, chunk('IEND'));

const text = (data: Data): Buffer<ArrayBuffer> => chunk('tEXt', 'AIGC\0', data);
const compressedText = (data: Data): Buffer<ArrayBuffer> => chunk('zTXt', 'AIGC\0\0', data);

const packet = (content: string): string =>
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" ' +
  `xmlns:t="http://www.tc260.org.cn/ns/AIGC/1.0/">${content}</rdf:RDF>`;
const xmp = (content: string): Buffer<ArrayBuffer> => chunk('iTXt', 'XML:com.adobe.xmp\0\0\0\0\0', packet(content));
const property = (label: string): string => `<t:AIGC>${label}</t:AIGC>`;

/** A big-endian TIFF block with only a `UserComment`. */
const exif = (...comment: Data[]): Buffer<ArrayBuffer> => {
  const value = join(...comment);
  const pointer = join('\0\x01', Buffer.from([0x87, 0x69]), '\0\x04', uint32(1), uint32(26), uint32(0));
  const entry = join('\0\x01', Buffer.from([0x92, 0x86]), '\0\x07', uint32(value.length), uint32(44), uint32(0));
  return chunk('eXIf', 'MM\0\x2a', uint32(8), pointer, entry, value);
};

const utf16 = (content: string, bigEndian: boolean): Buffer => {
  const units = Buffer.from(content, 'utf16le');
  return bigEndian ? units.swap16() : units;
};

/** What the labels say, by container. Nothing here may damage the file, or let the label's text out. */
const labelsIn = async (...chunks: Data[]): Promise<string[]> => {
  const result = await detect(png(...chunks));
  expect(result.error).toBeNull();
  expect(JSON.stringify(result)).not.toContain('SECRET');
  return result.signals.filter(({ kind }) => kind === 'aigc_label').map(({ container, value }) => `${container} ${value}`);
};

/** The same label object in each container. */
const everywhere = (label: string): Promise<string[]> =>
  labelsIn(xmp(property(label)), text(`{"AIGC":${label}}`), exif('ASCII\0\0\0', `{"AIGC":${label}}`));

const all = (value: string): string[] => [`xmp ${value}`, `png_text ${value}`, `exif ${value}`];

test.each([
  ['the number 1.0', '{"Label":1.0}', 'generated'],
  ['1 as a string with spaces', '{"Label":" 1 "}', 'generated'],
  ['a key and a value written as escapes', '{"\\u004cabel":"\\u0031"}', 'generated'],
  ['a repeated key, 1 the last time', '{"Label":2,"Label":1}', 'generated'],
  ['a repeated key, 1 the first time', '{"Label":1,"Label":2}', 'uncertain'],
  ['true', '{"Label":true}', 'uncertain'],
  ['the string 01', '{"Label":"01"}', 'uncertain'],
  ['1 in an array', '{"Label":[1]}', 'uncertain'],
  ['a key in another letter case', '{"label":1}', 'uncertain'],
  ['a wrapper too many', '{"AIGC":{"Label":1}}', 'uncertain'],
  ['no Label', '{"ContentProducer":"SECRET"}', 'uncertain'],
  ['no closing brace', '{"Label":1', 'uncertain'],
  ['half of a surrogate pair beside its Label', '{"Label":1,"ReservedCode1":"\\ud800"}', 'uncertain'],
])('a label with %s is judged alike in every container', async (_form, label, says) => {
  expect(await everywhere(label)).toEqual(all(says));
});

test('JSON is read down to the depth the plugin reads', async () => {
  const nested = (depth: number) => `{"Label":1,"ReservedCode1":${'['.repeat(depth)}${']'.repeat(depth)}}`;

  // In XMP the label is one level higher.
  expect(await everywhere(nested(61))).toEqual(all('generated'));
  expect(await everywhere(nested(62))).toEqual(['xmp generated', 'png_text uncertain', 'exif uncertain']);
  expect(await everywhere(nested(63))).toEqual(all('uncertain'));
});

/** ASCII text of `length` bytes, filled up between its start and its end. */
const ofLength = (length: number, start: string, end: string): string =>
  start + 'x'.repeat(length - start.length - end.length) + end;

test('a label is whole up to 64 KiB, and past them is cut back to its last whole member', async () => {
  // `Label` is the last member: it counts only when the text is not cut.
  const inXmp = (length: number) => labelsIn(xmp(property(ofLength(length, '{"r":"', '","Label":1}'))));
  const wrapped = (length: number) => ofLength(length, '{"AIGC":{"r":"', '","Label":1}}');

  expect(await inXmp(CAP)).toEqual(['xmp generated']);
  expect(await inXmp(CAP + 1)).toEqual(['xmp uncertain']);
  for (const form of [text, (label: string) => compressedText(deflateSync(label))]) {
    expect(await labelsIn(form(wrapped(CAP)))).toEqual(['png_text generated']);
    expect(await labelsIn(form(wrapped(CAP + 1)))).toEqual(['png_text uncertain']);
  }
  // The character code comes on top of the cap.
  expect(await labelsIn(exif('ASCII\0\0\0', wrapped(CAP)))).toEqual(['exif generated']);
  expect(await labelsIn(exif('ASCII\0\0\0', wrapped(CAP + 1)))).toEqual(['exif uncertain']);
});

const LONG = `"${'x'.repeat(3 * CAP)}`;

test.each([
  ['Label, then a long member', `{"Label":"1","r":${LONG}`, 'generated'],
  ['Label, then a member that is cut inside an object', `{"Label":1,"r":{"a":[1,2],"b":${LONG}`, 'generated'],
  ['Label, then a member that is cut inside an array', `{"Label":1,"r":[1,${LONG}`, 'generated'],
  ['Label, then a long member, on lines with tabs', `{\n\t"Label":1,\r\n\t"r":${LONG}`, 'generated'],
  ['Label after an array', `{"r":[1],"Label":1,"s":${LONG}`, 'generated'],
  ['Label as the member that is cut', `{"r":0,"Label":${LONG}`, 'uncertain'],
  ['a second Label, written as an escape, as the member that is cut', `{"Label":1,"r":0,"\\u004cabel":${LONG}`, 'uncertain'],
  ['a second Label, its escape in upper case, as the member that is cut', `{"Label":1,"r":0,"\\u004Cabel":${LONG}`, 'uncertain'],
  ['Label inside another member', `{"r":{"Label":1},"s":${LONG}`, 'uncertain'],
  ['an array around the member that is cut', `[{"Label":1},{"Label":1,"r":${LONG}`, 'uncertain'],
  ['damage before the cut', `{"Label":1,"r":SECRET,"s":${LONG}`, 'uncertain'],
  ['one member only', `{"Label":1${' '.repeat(3 * CAP)}`, 'uncertain'],
])('past the cap, a label with %s is judged by what is left', async (_form, label, says) => {
  expect(await everywhere(label)).toEqual(all(says));
});

test('past the cap, there must be one wrapper around the label', async () => {
  const past = (start: string) => labelsIn(text(`${start}${LONG}`), exif('ASCII\0\0\0', `${start}${LONG}`));

  expect(await past('{"o":0,"AIGC":{"Label":1},"r":')).toEqual(['png_text generated', 'exif generated']);
  // Only a wrapper in the outermost object, and a `Label` inside the wrapper, are those looked for.
  expect(await past('{"r":{"AIGC":1},"AIGC":{"Label":1,"r":')).toEqual(['png_text generated', 'exif generated']);
  expect(await past('{"AIGC":{"Label":1,"r":0},"Label":')).toEqual(['png_text generated', 'exif generated']);
  expect(await past('{"AIGC":{"Label":1,\\u0022Label\\u0022:')).toEqual(['png_text generated', 'exif generated']);
  expect(await past('{"AIGC":{"Label":1}},')).toEqual(['png_text uncertain', 'exif uncertain']);
  expect(await past('{"AIGC":{"Label":2},"AIGC":{"Label":1,"r":')).toEqual(['png_text uncertain', 'exif uncertain']);
  // In EXIF, a general field, text without the wrapper is no label.
  expect(await past('{"Label":1,"r":')).toEqual(['png_text uncertain']);
  expect(await past('{"r":{"AIGC":{"Label":1}},"s":')).toEqual(['png_text uncertain']);
});

test.each([
  ['nothing', '', []],
  ['white space and NULs', ' \n\0', []],
  ['white space past the cap', ' '.repeat(CAP + 1), ['png_text uncertain']],
  ['a label between white space and NULs', ' {"AIGC":{"Label":1}}\n\0', ['png_text generated']],
  ['Latin-1 text beside the Label', Buffer.from('{"AIGC":{"Label":1,"r":"caf\xe9"}}', 'latin1'), ['png_text generated']],
  ['a byte order mark', '\ufeff{"AIGC":{"Label":1}}', ['png_text uncertain']],
])('a PNG text that holds %s is read as the plugin reads it', async (_content, content, says) => {
  expect(await labelsIn(text(content))).toEqual(says);
});

const WRAPPED = '{"AIGC":{"Label":1,"ContentProducer":"SECRET"}}';
const LABEL = WRAPPED.slice(8, -1);

test('a UserComment holds a label only as an object with the key AIGC, even a damaged one', async () => {
  expect(await labelsIn(exif(WRAPPED))).toEqual(['exif generated']);
  expect(await labelsIn(exif('{"AIGC":{"Label":1},}'))).toEqual(['exif uncertain']);
  expect(await labelsIn(exif('{"r":{"AIGC":1},}'))).toEqual([]);
  // Escaped quotes make no key.
  expect(await labelsIn(exif('{\\u0022AIGC\\u0022:{\\u0022Label\\u0022:1}}'))).toEqual([]);
  expect(await labelsIn(exif('{"AIGC":null}'))).toEqual(['exif uncertain']);
  expect(await labelsIn(exif(`[${WRAPPED}]`))).toEqual([]);
  expect(await labelsIn(exif('ASCII\0\0\0', `AIGC ${WRAPPED}`))).toEqual([]);
});

test.each([
  ['the byte order of the file', utf16(WRAPPED, true)],
  ['the other byte order', utf16(WRAPPED, false)],
  ['a byte order mark', join(Buffer.from([0xff, 0xfe]), utf16(WRAPPED, false))],
])('a UserComment in UTF-16 is read in %s', async (_order, comment) => {
  expect(await labelsIn(exif('UNICODE\0', comment))).toEqual(['exif generated']);
});

test('XMP gives a label for each item of an array, and joins the text around comments', async () => {
  const long = 'x'.repeat(5000);
  const items = '<rdf:Seq><rdf:li>{"Label":2}</rdf:li><rdf:li/><rdf:li>{"Label":1}</rdf:li></rdf:Seq>';

  expect(await labelsIn(xmp(property(items)))).toEqual(['xmp uncertain', 'xmp generated']);
  expect(await labelsIn(xmp(property('{"Label"<!-- -->:<![CDATA[1}]]>')))).toEqual(['xmp generated']);
  expect(await labelsIn(xmp(property(`{"r":"${long}<!-- -->","Label":1}`)))).toEqual(['xmp generated']);
  // What follows a comment can take the text over the cap.
  expect(await labelsIn(xmp(property(`${ofLength(CAP, '{"r":"', '","Label":1}')}<!-- -->x`)))).toEqual(['xmp uncertain']);
  expect(await labelsIn(xmp(`<t:AIGC rdf:resource='${LABEL}'/>`))).toEqual(['xmp generated']);
});

test('the first 8 labels count in an XMP packet, blank ones left out, and in the PNG text of a file, all counted', async () => {
  const uncertain = property('{}').repeat(7);
  const certain = property(LABEL);

  expect(await labelsIn(xmp(property(' ').repeat(9) + uncertain + certain))).toEqual(['xmp uncertain', 'xmp generated']);
  expect(await labelsIn(xmp(uncertain + property('{}') + certain))).toEqual(['xmp uncertain']);
  // Each packet has its own 8.
  expect(await labelsIn(xmp(uncertain + property('{}')), xmp(certain))).toEqual(['xmp uncertain', 'xmp generated']);

  const blank = text('');
  expect(await labelsIn(...Array<Data>(7).fill(blank), text(WRAPPED))).toEqual(['png_text generated']);
  expect(await labelsIn(...Array<Data>(8).fill(blank), text(WRAPPED))).toEqual([]);
});

test('compressed data that stops early makes the label unreadable, unless only its start was read', async () => {
  const label = join(WRAPPED.slice(0, -2), ',"r":"', Buffer.alloc(CAP, 'x'), '"}}');

  expect(await labelsIn(compressedText(deflateSync(WRAPPED).subarray(0, -4)))).toEqual(['png_text uncertain']);
  expect(await labelsIn(compressedText(deflateSync(label).subarray(0, -4)))).toEqual(['png_text generated']);
  expect(await labelsIn(chunk('zTXt', 'AIGC\0'))).toEqual(['png_text uncertain']);

  // Empty blocks take the chunk past what is read of one, before its text reaches the cap.
  const start = deflateSync(WRAPPED, { finishFlush: constants.Z_SYNC_FLUSH });
  const emptyBlocks = Buffer.alloc(5 * CAP, Buffer.from([0, 0, 0, 0xff, 0xff]));
  expect(await labelsIn(compressedText(join(start, emptyBlocks)))).toEqual(['png_text generated']);
});

test('labels use up nothing that other text is counted against', async () => {
  const labels = Array<Data>(40).fill(compressedText('junk'));
  // With these, the Comment is the last of the 32 free texts read.
  const titles = Array<Data>(31).fill(chunk('tEXt', 'Title\0x'));
  const novelAi = [chunk('tEXt', 'Comment\0{"signed_hash":""}'), chunk('tEXt', 'Software\0NovelAI')];

  expect(await detect(png(...labels, ...titles, ...novelAi, chunk('zTXt', 'parameters\0\0', deflateSync('SECRET'))))).toMatchObject({
    status: 'generated',
    signals: [
      { value: 'parameters' },
      { value: 'Comment' },
      { kind: 'aigc_label', value: 'uncertain', confidence: 'low' },
      { kind: 'known_generator', value: 'NovelAI' },
    ],
    error: null,
  });
});

test('an unreadable label beside damage is a partial read, and a damaged container gives no label', async () => {
  const damaged = xmp(`${property(LABEL)}<open>`);

  expect(await detect(png(text('SECRET'), damaged))).toMatchObject({
    status: 'review',
    signals: [{ kind: 'aigc_label', value: 'uncertain', container: 'png_text' }],
    error: 'partial_read',
    error_reason: 'damaged_xmp',
  });
});
