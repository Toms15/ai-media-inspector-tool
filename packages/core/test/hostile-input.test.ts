import { expect, test } from 'vitest';
import { detect } from '@imprinta/core';

/* Limits and hostile bytes the corpus does not cover. Every file is generated here. */

const SOI = '\xff\xd8';
const SCAN = '\xff\xda';
const GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

/** The UTF-8 bytes of a text, as one character per byte. */
const utf8 = (text: string): string => String.fromCharCode(...new TextEncoder().encode(text));

const segment = (type: number, body: string): string =>
  `\xff${String.fromCharCode(type, (body.length + 2) >> 8, (body.length + 2) & 0xff)}${body}`;

const xmpSegment = (xml: string): string => segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${xml}`);

const file = (...parts: string[]): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(Buffer.from(parts.join(''), 'latin1'));

const jpegWithXmp = (xml: string): Uint8Array<ArrayBuffer> => file(SOI, xmpSegment(xml), SCAN);

/** An XMP packet whose rdf:Description holds the given attributes and content. */
const packet = (attributes: string, content = ''): string =>
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" ' +
  `${attributes}>${content}</rdf:Description></rdf:RDF></x:xmpmeta>`;

const generatedPacket = packet(`ext:DigitalSourceType="${GENERATED}"`);

const FAILED_XMP = { status: 'error', error: 'failed', error_reason: 'damaged_xmp', signals: [], tool: null };

test.each([
  ['an attribute', generatedPacket],
  ['element text', packet('', `<ext:DigitalSourceType> ${GENERATED}\n</ext:DigitalSourceType>`)],
  ['CDATA', packet('', `<ext:DigitalSourceType><![CDATA[${GENERATED}]]></ext:DigitalSourceType>`)],
  ['rdf:resource', packet('', `<ext:DigitalSourceType rdf:resource="${GENERATED}"/>`)],
  ['an array', packet('', `<ext:DigitalSourceType><rdf:Bag><rdf:li>${GENERATED}</rdf:li></rdf:Bag></ext:DigitalSourceType>`)],
  ['a packet after a byte order mark', utf8(`\ufeff${generatedPacket}`)],
  ['a packet with names outside ASCII', utf8(packet(`ext:DigitalSourceType="${GENERATED}" ext:\u00e9t\u00e9=""`, '<ext:\u540d/>'))],
  ['another prefix', generatedPacket.replaceAll('ext:', 'other:').replace('xmlns:ext', 'xmlns:other')],
])('a Digital Source Type is read from %s', async (_form, xml) => {
  expect(await detect(jpegWithXmp(xml))).toMatchObject({
    status: 'generated',
    signals: [{ kind: 'digital_source_type', value: GENERATED, container: 'xmp', confidence: 'high', scope: 'active' }],
  });
});

test('the usual prefix on another namespace is not a Digital Source Type', async () => {
  const xml = generatedPacket.replace('http://iptc.org/std/Iptc4xmpExt/2008-02-29/', 'http://example.com/');

  expect(await detect(jpegWithXmp(xml))).toMatchObject({ status: 'no_marker', signals: [], error: null });
});

test('white space in a namespace URI is part of it', async () => {
  const apart = packet(`ext:DigitalSourceType="${GENERATED}" xmlns:p="u" xmlns:q="u " xmlns:r="&#9;" p:a="" q:a="" r:a=""`);
  const padded = generatedPacket.replace('2008-02-29/', '2008-02-29/ ');

  expect(await detect(jpegWithXmp(apart))).toMatchObject({ status: 'generated', error: null });
  expect(await detect(jpegWithXmp(padded))).toMatchObject({ status: 'no_marker', signals: [], error: null });
});

test('a name takes the innermost declaration, and an attribute never the default one', async () => {
  const inner = `<a xmlns:ext="u" ext:DigitalSourceType="${GENERATED}"/>`;
  const byDefault = `<a xmlns="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" DigitalSourceType="${GENERATED}"><b xmlns=""/></a>`;

  expect(await detect(jpegWithXmp(packet('', inner + byDefault)))).toMatchObject({ status: 'no_marker', signals: [], error: null });
});

test.each([
  ['declares a DTD', `<!DOCTYPE x>${generatedPacket}`],
  ['declares entities', `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]>${generatedPacket}`],
  ['uses an undeclared entity', packet(`ext:DigitalSourceType="${GENERATED}"`, '&a;')],
  ['uses an undeclared prefix', packet(`ext:DigitalSourceType="${GENERATED}" no:x=""`)],
  ['uses a prefix after its element ends', packet(`ext:DigitalSourceType="${GENERATED}"`, '<a xmlns:p="u"/><p:a/>')],
  ['declares a prefix with an empty URI', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:p=""`)],
  ['binds xml to its URI with a space', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:xml="http://www.w3.org/XML/1998/namespace "`)],
  ['binds another prefix to the URI of xmlns', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:p="http://www.w3.org/2000/xmlns/"`)],
  ['binds another prefix to the URI of xml', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:p="http://www.w3.org/XML/1998/namespace"`)],
  ['declares the prefix xmlns', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:xmlns="u"`)],
  ['has a name that starts with a colon', packet(`ext:DigitalSourceType="${GENERATED}"`, '<:a/>')],
  ['has a name with two colons', packet(`ext:DigitalSourceType="${GENERATED}"`, '<ext:a:b/>')],
  ['has two prefixes for one URI and repeats a name', packet(`ext:DigitalSourceType="${GENERATED}" xmlns:p=" " xmlns:q="&#32;" p:a="" q:a=""`)],
  ['has a colon in the name of an instruction', packet(`ext:DigitalSourceType="${GENERATED}"`, '<?a:b?>')],
  ['starts with two byte order marks', utf8(`\ufeff\ufeff${generatedPacket}`)],
  ['has an element whose local name starts with a digit', packet(`ext:DigitalSourceType="${GENERATED}"`, '<ext:1a/>')],
  ['has an attribute whose local name starts with a digit', packet(`ext:DigitalSourceType="${GENERATED}" ext:1a="v"`)],
  ['is cut', generatedPacket.slice(0, -1)],
  ['is empty', ''],
  ['is not UTF-8', packet(`ext:DigitalSourceType="${GENERATED}"`, '\xff')],
  ['is UTF-16', [...generatedPacket].join('\0') + '\0'],
  ['nests elements too deep', packet(`ext:DigitalSourceType="${GENERATED}"`, '<x:a>'.repeat(300) + '</x:a>'.repeat(300))],
])('an XMP packet that %s is damage, and gives no Signal', async (_problem, xml) => {
  expect(await detect(jpegWithXmp(xml))).toMatchObject(FAILED_XMP);
});

// The corpus covers the caps themselves, but compares only the error kind.
test.each([
  ['1025 attributes on one element', `<x:a${Array.from({ length: 1025 }, (_, index) => ` a${index}=""`).join('')}/>`, 'over_limit'],
  ['1025 raw > in the values of one element', `<x:a b="${'>'.repeat(1025)}"/>`, 'over_limit'],
  ['1025 namespace declarations', '<x:a xmlns:p="u:p"/>'.repeat(1025), 'over_limit'],
  ['1025 instructions whose name starts with xml', '<?xmlq?>'.repeat(1025), 'over_limit'],
  ['an element name of 50,001 bytes', `<${'a'.repeat(50001)}/>`, 'damaged_xmp'],
  ['an attribute name of 50,001 bytes', `<x:a ${'a'.repeat(50001)}=""/>`, 'damaged_xmp'],
  ['an instruction name of 50,001 bytes', `<?${'a'.repeat(50001)}?>`, 'damaged_xmp'],
  ['an instruction whose name is not closed', '<?x?y?>', 'damaged_xmp'],
])('an XMP packet with %s says why it is damage', async (_problem, content, reason) => {
  const xml = packet(`ext:DigitalSourceType="${GENERATED}"`, content);

  expect(await detect(jpegWithXmp(xml))).toMatchObject({ status: 'error', signals: [], error_reason: reason });
});

const TOO_MANY_DECLARATIONS = '<x:a xmlns:p="u:p"/>'.repeat(1025);
const LONG_URI = `<x:a xmlns:p="${'u'.repeat(1025)}"/>`;

// The same one as the plugin, whose parser reads 512 bytes at a time.
test.each([
  ['bytes that are not UTF-8, then too many declarations', `\xff${TOO_MANY_DECLARATIONS}`, 'over_limit'],
  ['too many declarations, then bytes that are not UTF-8', `${TOO_MANY_DECLARATIONS}\xff`, 'over_limit'],
  ['a byte order mark of UTF-16, then too many declarations', TOO_MANY_DECLARATIONS, 'damaged_xmp', '\xff\xfe'],
  ['a bad reference in text, then too many declarations', `&bad;${TOO_MANY_DECLARATIONS}`, 'damaged_xmp'],
  ['a bad reference in a value, then too many declarations', `<x:a b="&#0;"/>${TOO_MANY_DECLARATIONS}`, 'damaged_xmp'],
  ['good references, then too many declarations', `&lt;&#9;&#x0010FFFF;${TOO_MANY_DECLARATIONS}`, 'over_limit'],
  ['too many declarations, then a bad reference', `${TOO_MANY_DECLARATIONS}&bad;`, 'over_limit'],
  ['-- in a comment, then too many declarations', `<!-- a -- b -->${TOO_MANY_DECLARATIONS}`, 'damaged_xmp'],
  ['a colon in the name of an instruction, then too many declarations', `<?a:b?>${TOO_MANY_DECLARATIONS}`, 'damaged_xmp'],
  ['an instruction whose name is not closed, then too many declarations', `<?x?y?>${TOO_MANY_DECLARATIONS}`, 'over_limit'],
  ['a long namespace URI alone', LONG_URI, 'over_limit'],
  ['a long namespace URI and an undeclared prefix in one tag', LONG_URI.replace('/>', ' q:b=""/>'), 'damaged_xmp'],
  ['a long namespace URI, then malformed XML', `${LONG_URI}</x:b>`, 'damaged_xmp'],
  ['a long namespace URI, then malformed XML over 512 bytes later', `${LONG_URI}${' '.repeat(513)}</x:b>`, 'over_limit'],
  ['a long namespace URI, then a bad reference over 512 bytes later', `${LONG_URI}${' '.repeat(513)}&bad;`, 'damaged_xmp'],
])('of two faults in an XMP packet, the first is reported: %s', async (_faults, content, reason, start = '') => {
  expect((await detect(jpegWithXmp(start + packet('', content)))).error_reason).toBe(reason);
});

test('stored values are cut by UTF-8 bytes, never inside a character', async () => {
  // 254 and 98 bytes, then characters of 4 and 3 bytes.
  const source = utf8(`${'a'.repeat(254)}\u{1f600}`);
  const tool = utf8(`${'t'.repeat(98)}\u20ac`);
  const { signals, tool: kept } = await detect(
    jpegWithXmp(packet(`ext:DigitalSourceType="${source}" xmp:CreatorTool="${tool}"`)),
  );

  expect(signals.map(({ value }) => value)).toEqual(['a'.repeat(254)]);
  expect(kept).toBe('t'.repeat(98));
});

test.each([
  ['2026-11-30T09:15:00+02:00', '2026-11-30T09:15:00+02:00'],
  ['2026-11-30T09:15:07.123Z', '2026-11-30T09:15:07+00:00'],
  ['2024-02-29', '2024-02-29T00:00:00+00:00'],
  ['2026-02-29', null],
  ['2026-11-30T25:00', null],
  ['yesterday', null],
])('the creation date %s is read as %s', async (written, expected) => {
  const result = await detect(jpegWithXmp(packet(`xmp:CreateDate="${written}"`)));

  expect(result.creation_date).toBe(expected);
});

const camera = packet('ext:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture"');

test.each([
  ['a false segment length', '\xff\xe0\xff\xff', 'damaged_structure'],
  ['no marker where one must be', 'junk', 'damaged_structure'],
  ['nothing after the last segment', '', 'damaged_structure'],
  ['endless fill bytes', '\xff'.repeat(100), 'damaged_structure'],
  ['too many segments', segment(0xe0, '').repeat(1100), 'over_limit'],
  ['too much metadata', xmpSegment(`<a>${' '.repeat(65000)}</a>`).repeat(140), 'over_limit'],
  ['another damaged packet', xmpSegment('<a>') + SCAN, 'damaged_xmp'],
])('after %s, only an AI Signal already read stands', async (_problem, rest, reason) => {
  expect(await detect(file(SOI, xmpSegment(generatedPacket), rest))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: reason,
  });
  expect(await detect(file(SOI, xmpSegment(camera), rest))).toMatchObject({
    status: 'error',
    error: 'failed',
    error_reason: reason,
  });
});

test('a Blob is read only where its metadata is', async () => {
  const image = new Blob([jpegWithXmp(generatedPacket), new Uint8Array(1024 * 1024)]);
  let read = 0;
  const slice = image.slice.bind(image);
  image.slice = (start = 0, end = image.size) => {
    read += end - start;
    return slice(start, end);
  };

  expect(await detect(image)).toMatchObject({ status: 'generated', error: null });
  expect(read).toBeLessThan(16 * 1024);
});

test('a Blob that can no longer be read is an error', async () => {
  const image = new Blob([jpegWithXmp(generatedPacket)]);
  image.slice = () => {
    throw new DOMException('The file changed.', 'NotReadableError');
  };

  expect(await detect(image)).toMatchObject({ status: 'error', error: 'failed', error_reason: 'unreadable_file' });
});

/** An unsigned integer of `length` bytes, as one character per byte. */
const integer = (value: number, length: number, littleEndian = false): string => {
  const bytes = Array.from({ length }, (_, index) => String.fromCharCode(Math.floor(value / 256 ** index) % 256));
  return (littleEndian ? bytes : bytes.reverse()).join('');
};

interface Tag {
  readonly tag: number;
  readonly value?: string;
  readonly type?: number;
  /** A false offset in place of the value's own. */
  readonly offset?: number;
}

const ASCII = 2;
const PAST_THE_END = 0xffffff00;

/** An EXIF segment with the tags of its first directory and of the Exif one. */
const exifSegment = (main: Tag[], exif: Tag[] = [], littleEndian = false): string => {
  const number = (value: number, length: number): string => integer(value, length, littleEndian);
  const directory = (tags: Tag[], start: number): string => {
    let data = '';
    const entries = tags.map(({ tag, value = '', type = ASCII, offset }) => {
      const count = offset === undefined ? value.length : 100;
      const own = start + 2 + 12 * tags.length + 4 + data.length;
      const isInline = offset === undefined && count <= 4;
      if (!isInline) data += value;
      const field = isInline ? value.padEnd(4, '\0') : number(offset ?? own, 4);
      return number(tag, 2) + number(type, 2) + number(count, 4) + field;
    });
    return number(tags.length, 2) + entries.join('') + number(0, 4) + data;
  };

  const exifStart = 8;
  const exifDirectory = directory(exif, exifStart);
  const mainStart = exifStart + exifDirectory.length;
  const pointer: Tag = { tag: 0x8769, value: number(exifStart, 4), type: 4 };
  const header = littleEndian ? 'II\x2a\0' : 'MM\0\x2a';
  return segment(0xe1, `Exif\0\0${header}${number(mainStart, 4)}${exifDirectory}${directory([...main, pointer], mainStart)}`);
};

const SOFTWARE: Tag = { tag: 0x0131, value: 'GIMP 2.10\0' };

test.each([
  ['big-endian', exifSegment([SOFTWARE], [{ tag: 0x9003, value: '2026:11:30 09:15:00\0' }]), 'GIMP 2.10'],
  ['little-endian', exifSegment([SOFTWARE], [{ tag: 0x9003, value: '2026:11:30 09:15:00\0' }], true), 'GIMP 2.10'],
  [
    'with a value inside its entry',
    exifSegment([{ ...SOFTWARE, value: 'ACR\0' }], [{ tag: 0x9003, value: '2026:11:30 09:15:00\0' }]),
    'ACR',
  ],
  [
    'with bytes that are not UTF-8',
    exifSegment([{ ...SOFTWARE, value: 'a\xe2\x82b\xff\xc3\xa9' }], [{ tag: 0x9003, value: '2026:11:30 09:15:00\0' }]),
    'a??b?\u00e9',
  ],
])('the tool and the creation date are read from EXIF %s', async (_form, exif, tool) => {
  expect(await detect(file(SOI, exif, SCAN))).toMatchObject({
    status: 'no_marker',
    signals: [],
    tool,
    creation_date: '2026-11-30T09:15:00+00:00',
    error: null,
  });
});

test.each([
  ['a false header', segment(0xe1, 'Exif\0\0MM\x2a\0'), 'damaged_exif'],
  ['a directory past the end', segment(0xe1, `Exif\0\0MM\0\x2a${integer(PAST_THE_END, 4)}`), 'damaged_exif'],
  ['too many entries', segment(0xe1, `Exif\0\0MM\0\x2a${integer(8, 4)}\xff\xff${'\0'.repeat(60000)}`), 'over_limit'],
  ['a false offset in Software', exifSegment([{ ...SOFTWARE, offset: PAST_THE_END }]), 'damaged_exif'],
  ['a false offset in DateTimeOriginal', exifSegment([SOFTWARE], [{ tag: 0x9003, offset: PAST_THE_END }]), 'damaged_exif'],
  ['a false offset in UserComment', exifSegment([SOFTWARE], [{ tag: 0x9286, type: 7, offset: PAST_THE_END }]), 'damaged_exif'],
  ['a false offset in Model', exifSegment([SOFTWARE, { tag: 0x0110, offset: PAST_THE_END }]), 'damaged_exif'],
])('EXIF with %s is damage, and gives nothing', async (_problem, exif, reason) => {
  expect(await detect(file(SOI, exif, SCAN))).toMatchObject({ status: 'error', error_reason: reason, tool: null });
});

test.each([
  ['XPTitle', { tag: 0x9c9b, type: 1, offset: PAST_THE_END }],
  ['an ImageDescription that is not ASCII', { tag: 0x010e, type: 129, offset: PAST_THE_END }],
  ['a tag that is not used', { tag: 0x013b, offset: PAST_THE_END }],
])('a false EXIF offset in %s is skipped', async (_tag, tag) => {
  expect(await detect(file(SOI, exifSegment([tag, SOFTWARE]), SCAN))).toMatchObject({
    status: 'no_marker',
    tool: 'GIMP 2.10',
    error: null,
  });
});

/** A `UserComment` with its character code, 8 bytes. */
const comment = (value: string): Tag => ({ tag: 0x9286, type: 7, value });
const NO_CODE = '\0'.repeat(8);
const utf16 = (text: string): string => [...text].map((character) => `\0${character}`).join('');
const utf16le = (text: string): string => [...text].map((character) => `${character}\0`).join('');

const INFOTEXT = 'SECRET\nSteps: 20, Sampler: Euler a, Seed: 1';
const NOVELAI = '{"prompt":"SECRET","steps":28,"seed":1}';
/** NovelAI's settings with one more value, that many objects deep, the settings included. */
const nested = (depth: number): string =>
  `{"steps":28,"seed":1,"a":${'{"a":'.repeat(depth - 2)}{}${'}'.repeat(depth - 2)}}`;

const parametersIn = async (exif: string): Promise<object> => {
  const result = await detect(file(SOI, exif, SCAN));
  expect(JSON.stringify(result)).not.toContain('SECRET');
  return result;
};

test.each([
  ['UTF-16 in the order of a little-endian file', exifSegment([], [comment(`UNICODE\0${utf16le(INFOTEXT)}`)], true)],
  ['UTF-16 in the other order', exifSegment([], [comment(`UNICODE\0${utf16(INFOTEXT)}`)], true)],
  ['UTF-16 after a big-endian byte order mark', exifSegment([], [comment(`UNICODE\0\xfe\xff${utf16(NOVELAI)}`)], true)],
  ['UTF-16 with final NULs and an odd byte', exifSegment([], [comment(`UNICODE\0${utf16(NOVELAI)}\0\0\0`)])],
  ['text without a character code', exifSegment([], [comment(NOVELAI)])],
  ['an infotext that is not UTF-8', exifSegment([], [comment(`${NO_CODE}\xff${INFOTEXT}`)])],
  ['settings with a signed hash alone', exifSegment([], [comment('{"signed_hash":"SECRET"}')])],
  ['settings with an escaped key', exifSegment([], [comment(String.raw`{"st\u0065ps":28,"seed":1,"a":"\ud83d\ude00\\ud83d"}`)])],
  ['settings nested as deep as is read', exifSegment([], [comment(nested(63))])],
])('generation parameters are read from a UserComment holding %s', async (_form, exif) => {
  expect(await parametersIn(exif)).toMatchObject({
    status: 'generated',
    signals: [{ kind: 'generation_parameters', value: 'UserComment', container: 'exif', confidence: 'medium' }],
    error: null,
  });
});

test.each([
  ['a seed on another line', [], [comment(`${NO_CODE}Steps: 20,\nSeed: 1`)]],
  ['steps in the middle of a line', [], [comment(`${NO_CODE}SECRET Steps: 20, Seed: 1`)]],
  ['no comma after the steps', [], [comment(`${NO_CODE}Steps: 20 Seed: 1`)]],
  ['a word that ends in Seed', [], [comment(`${NO_CODE}Steps: 20, VariationSeed: 1`)]],
  ['settings without a seed', [], [comment('{"steps":28,"a":{"seed":1}}')]],
  ['cut settings', [], [comment(NOVELAI.slice(0, -1))]],
  ['settings that are not UTF-8', [], [comment(NOVELAI.replace('SECRET', '\xff'))]],
  ['settings with half of a surrogate pair', [], [comment(NOVELAI.replace('SECRET', String.raw`\ud83d`))]],
  ['settings nested too deep', [], [comment(nested(64))]],
  ['settings nested without end', [], [comment(`{"steps":28,"seed":1,"a":${'['.repeat(60_000)}`)]],
  ['a type that is not text', [], [{ ...comment(NOVELAI), type: 3 }]],
  ['a Model with a prompt that is no JSON', [{ tag: 0x0110, value: 'prompt:{SECRET}\0' }], []],
  ['a Model with JSON alone', [{ tag: 0x0110, value: '{"class_type":"SECRET"}\0' }], []],
  ['a Model that is not ASCII', [{ tag: 0x0110, value: 'prompt:{"a":1}', type: 7 }], []],
])('EXIF with %s has no generation parameters, and is no damage', async (_form, main, exif) => {
  expect(await parametersIn(exifSegment(main, exif))).toMatchObject({ status: 'no_marker', signals: [], error: null });
});

const dataset = (number: number, value: string, size = value.length): string =>
  `\x1c\x02${String.fromCharCode(number)}${integer(size, 2)}${value}`;

const imageResource = (id: number, data: string, signature = '8BIM'): string =>
  `${signature}${integer(id, 2)}\x03abc${integer(data.length, 4)}${data}${data.length % 2 ? '\0' : ''}`;

const photoshopSegment = (part: string): string => segment(0xed, `Photoshop 3.0\0${part}`);

test('IPTC is read from image resources split at any byte', async () => {
  const resources = imageResource(0x03ed, 'odd') + imageResource(0x0404, dataset(5, 'A title') + dataset(65, ' Capture One '));

  for (let at = 0; at <= resources.length; at++) {
    const parts = [resources.slice(0, at), resources.slice(at)].map(photoshopSegment);
    expect(await detect(file(SOI, ...parts, SCAN))).toMatchObject({ status: 'no_marker', tool: 'Capture One', error: null });
  }
});

test('an IPTC dataset with a false size is damage, and an extended one ends the block', async () => {
  const jpeg = (last: string): Uint8Array =>
    file(SOI, photoshopSegment(imageResource(0x0404, dataset(65, 'Capture One') + last)), SCAN);

  expect(await detect(jpeg(dataset(120, 'cut', 100)))).toMatchObject({
    status: 'error',
    error_reason: 'damaged_iptc',
    tool: null,
  });
  expect(await detect(jpeg(dataset(120, 'large', 0x8004)))).toMatchObject({ status: 'no_marker', tool: 'Capture One' });
});

/** The result of a JPEG with these image resources. */
const withResources = (...resources: string[]) => detect(file(SOI, photoshopSegment(resources.join('')), SCAN));

/** The result of a JPEG with these IIM blocks, each in an image resource. */
const withBlocks = (...blocks: string[]) => withResources(...blocks.map((block) => imageResource(0x0404, block)));

const PROGRAM = dataset(65, 'Capture One');
const EMPTY = dataset(5, '');
const EXTENDED = dataset(120, 'large', 0x8000);

// The corpus case at the cap also needs the known generators, so it cannot tell yet that the blocks are read.
test('IPTC datasets are counted over all the blocks of a file, extended ones left out', async () => {
  const most = [PROGRAM + EMPTY.repeat(2047) + EXTENDED, EMPTY.repeat(2048) + EXTENDED];

  expect(await withBlocks(...most)).toMatchObject({ status: 'no_marker', tool: 'Capture One', error: null });
  expect(await withBlocks(...most, EMPTY)).toMatchObject({ status: 'error', error_reason: 'over_limit', tool: null });
});

test('a damaged IIM block spoils only itself, but its datasets count, and the cap is reported before it', async () => {
  const damaged = (sound: number): string => PROGRAM + EMPTY.repeat(sound - 1) + dataset(5, 'cut', 100);
  const next = dataset(65, 'GIMP');

  expect(await withBlocks(damaged(4094), next)).toMatchObject({ error_reason: 'damaged_iptc', tool: 'GIMP' });
  expect(await withBlocks(damaged(4095), next)).toMatchObject({ error_reason: 'over_limit', tool: null });
});

// The corpus case at the cap also needs the known generators, so it cannot tell yet that the block is read.
test('one more image resource than the cap is damage, false or not, and fewer than its 12 bytes are ignored', async () => {
  const most = '8BIM\x03\xed\0\0\0\0\0\0'.repeat(4095) + imageResource(0x0404, PROGRAM);

  expect(await withResources(most, '8BIM\x03\xed\0\0\0\0\0')).toMatchObject({ status: 'no_marker', tool: 'Capture One' });
  expect(await withResources(most, '8BIM\x03\xed\0\0\xff\xff\xff\xff')).toMatchObject({ error_reason: 'over_limit', tool: null });
});

// The corpus case with these signatures also needs the known generators.
test('image resources are walked under five signatures, and IPTC is read from an 8BIM one only', async () => {
  const others = ['PHUT', 'DCSR', 'AgHg', 'MeSa'].map((name) => imageResource(0x0404, dataset(65, 'GIMP'), name));

  expect(await withResources(...others, imageResource(0x0404, PROGRAM))).toMatchObject({ tool: 'Capture One', error: null });
});

test.each([
  ['11 bytes', 'x'.repeat(11), false],
  ['12 zero bytes', '\0'.repeat(12), false],
  ['12 bytes, the last one not zero', `${'\0'.repeat(11)}x`, true],
])('after the image resources, %s that are not one more', async (_length, tail, isDamage) => {
  expect(await withResources(imageResource(0x0404, PROGRAM), tail)).toMatchObject(
    isDamage ? { error_reason: 'damaged_iptc', tool: null } : { tool: 'Capture One', error: null },
  );
});

test.each([
  ['4 bytes', 'junk', false],
  ['5 zero bytes', '\0'.repeat(5), false],
  ['junk after an extended dataset', `${EXTENDED}junk!`, false],
  ['5 bytes, the last one not zero', '\0\0\0\0x', true],
])('after the datasets of an IIM block, %s that are not one more', async (_length, tail, isDamage) => {
  expect(await withBlocks(PROGRAM + tail, dataset(65, 'GIMP'))).toMatchObject(
    isDamage ? { error_reason: 'damaged_iptc', tool: 'GIMP' } : { tool: 'Capture One', error: null },
  );
});

const GUID = '0123456789ABCDEF0123456789ABCDEF';

const extendedSegment = (part: string, fullLength: number, offset: number, guid = GUID): string =>
  segment(0xe1, `http://ns.adobe.com/xmp/extension/\0${guid}${integer(fullLength, 4)}${integer(offset, 4)}${part}`);

const naming = packet(`xmlns:note="http://ns.adobe.com/xmp/note/" note:HasExtendedXMP="${GUID}"`);
const size = generatedPacket.length;
const [first, second] = [generatedPacket.slice(0, 100), generatedPacket.slice(100)];

test.each([
  ['a gap', extendedSegment(first, size, 0) + extendedSegment(second.slice(1), size, 101), 'damaged_xmp'],
  ['an overlap', extendedSegment(first, size, 0) + extendedSegment(second, size, 99), 'damaged_xmp'],
  ['a repeated chunk', extendedSegment(first, size, 0).repeat(2) + extendedSegment(second, size, 100), 'damaged_xmp'],
  ['chunks that disagree on the length', extendedSegment(first, size, 0) + extendedSegment(second, size + 1, 100), 'damaged_xmp'],
  ['a missing end', extendedSegment(first, size, 0), 'damaged_xmp'],
  ['a length over the cap', extendedSegment(first, 0xffffffff, 0), 'over_limit'],
  ['a length over the cap, then another one', extendedSegment(first, 0xffffffff, 0) + extendedSegment(second, size, 100), 'over_limit'],
  ['only chunks of another GUID', extendedSegment(generatedPacket, size, 0, GUID.toLowerCase()), 'damaged_xmp'],
  ['XML that is not well-formed', extendedSegment(first, first.length, 0), 'damaged_xmp'],
])('Extended XMP with %s is damage, and gives no Signal', async (_problem, chunks, reason) => {
  expect(await detect(file(SOI, xmpSegment(naming), chunks, SCAN))).toMatchObject({
    status: 'error',
    signals: [],
    error_reason: reason,
  });
});

// The corpus compares only the error kind, not which damage is reported.
test('of several damages in a JPEG, the first one met is reported: the walk, then C2PA, IPTC and Extended XMP', async () => {
  const description = `jumdc2pa\0\x11\0\x10\x80\0\0\xaa\0\x38\x9b\x71\x03c2pa\0`;
  const cutStore = segment(0xeb, `JP\0\x01${integer(1, 4)}${integer(999, 4)}jumb${integer(30, 4)}${description}`);
  const falseResource = photoshopSegment(`8BIM\x04\x04\0\0${integer(PAST_THE_END, 4)}`);
  const missingExtension = xmpSegment(naming);
  const reasonOf = async (...parts: string[]) => (await detect(file(SOI, missingExtension, ...parts))).error_reason;

  expect(await reasonOf(falseResource, cutStore, '\xff\xe0\xff\xff')).toBe('damaged_structure');
  expect(await reasonOf(falseResource, cutStore, SCAN)).toBe('damaged_c2pa');
  expect(await reasonOf(falseResource, SCAN)).toBe('damaged_iptc');
  expect(await reasonOf(SCAN)).toBe('damaged_xmp');

  // Payloads are parsed after the walk, the XMP ones before the IPTC ones.
  const junkInBlock = photoshopSegment(imageResource(0x0404, 'junk!'));
  expect((await detect(file(SOI, junkInBlock, xmpSegment('<a>'), SCAN))).error_reason).toBe('damaged_xmp');
});

test('payloads refused by the caps are damage, and the walk of a JPEG goes on', async () => {
  // An empty TIFF, padded: 129 of them leave less than 4 KB of the 8 MiB. What is refused is not counted, so the XMP fits.
  const exif = segment(0xe1, `Exif\0\0${'MM\0\x2a\0\0\0\x08'.padEnd(65_000, '\0')}`);
  const program = photoshopSegment(imageResource(0x0404, PROGRAM));
  const refused = photoshopSegment(imageResource(0x03ed, '\0'.repeat(4000)));

  // When a segment is refused, no image resources can be joined: neither those before it nor those after it.
  expect(await detect(file(SOI, program, exif.repeat(129), refused, program, xmpSegment(generatedPacket), SCAN))).toMatchObject({
    status: 'generated',
    tool: null,
    error: 'partial_read',
    error_reason: 'over_limit',
  });

  // Damage in a payload comes before what stops the walk later, and before the joins.
  const tooMany = exifSegment([]).repeat(257);
  const falseResource = photoshopSegment(`8BIM\x04\x04\0\0${integer(PAST_THE_END, 4)}`);
  expect((await detect(file(SOI, falseResource, tooMany, '\xff\xe0\xff\xff'))).error_reason).toBe('over_limit');
});

test('Extended XMP that no packet names is ignored, even a false one', async () => {
  const chunk = extendedSegment(first, 0xffffffff, 7);

  expect(await detect(file(SOI, xmpSegment(camera), chunk, SCAN))).toMatchObject({ status: 'no_marker', error: null });
});

test('Extended XMP counts once when a second packet does not name it', async () => {
  const { status, signals } = await detect(
    file(SOI, xmpSegment(naming), xmpSegment(camera), extendedSegment(generatedPacket, size, 0), SCAN),
  );

  expect(status).toBe('generated');
  expect(signals.filter(({ value }) => value === GENERATED)).toHaveLength(1);
});

test.each([
  ['an attribute', packet('ext:AIPromptInformation="SECRET"'), 'review', ['AIPromptInformation']],
  ['CDATA', packet('', '<ext:AISystemUsed><![CDATA[SECRET]]></ext:AISystemUsed>'), 'review', ['AISystemUsed']],
  [
    'an array, whose first item is blank',
    packet('', '<ext:AIPromptInformation><rdf:Alt><rdf:li> </rdf:li><rdf:li>SECRET</rdf:li></rdf:Alt></ext:AIPromptInformation>'),
    'review',
    ['AIPromptInformation'],
  ],
  [
    'both of the fields that are information only',
    packet('ext:AISystemVersionUsed="SECRET"', '<ext:AIPromptWriterName>SECRET</ext:AIPromptWriterName>'),
    'no_marker',
    ['AISystemVersionUsed', 'AIPromptWriterName'],
  ],
  ['fields left blank', packet('ext:AISystemUsed=" "', '<ext:AIPromptInformation> </ext:AIPromptInformation>'), 'no_marker', []],
])('IPTC AI fields are read from %s, and their text is not kept', async (_form, xml, status, fields) => {
  // Twice, since a field counts once however many packets fill it in.
  const result = await detect(file(SOI, xmpSegment(xml).repeat(2), SCAN));

  expect(result).toMatchObject({ status, error: null });
  expect(result.signals.map(({ value }) => value)).toEqual(fields);
  expect(JSON.stringify(result)).not.toContain('SECRET');
});

const provenance = (uri: string): string => packet(`xmlns:dcterms="http://purl.org/dc/terms/" dcterms:provenance="${uri}"`);

test.each([
  ['http', 'http://example.com/m'],
  ['a host that is not plain', 'https://user@example.com/m'],
  ['a label that ends in a hyphen', 'https://example-.com/m'],
  ['a space', 'https://example.com/a manifest'],
  ['a character outside ASCII', utf8('https://example.com/\u00e9')],
  ['256 bytes', `https://example.com/${'a'.repeat(236)}`],
])('a provenance URI with %s is no Remote manifest reference', async (_problem, uri) => {
  expect(await detect(jpegWithXmp(provenance(uri)))).toMatchObject({
    c2pa: { presence: 'none', remote_manifest_uri: null },
    signature_state: 'unsigned',
  });
});

test('a Remote manifest reference of 255 bytes is kept whole, also from Extended XMP', async () => {
  const uri = `https://example.com:8443/${'a'.repeat(230)}`;
  const extended = provenance(uri);

  expect(
    await detect(file(SOI, xmpSegment(naming), extendedSegment(extended, extended.length, 0), SCAN)),
  ).toMatchObject({
    status: 'no_marker',
    c2pa: { presence: 'remote_reference', readable: true, remote_manifest_uri: uri },
    signature_state: 'not_verified',
  });
});

// A store counts once its label is there, 46 bytes into the segment.
test.each([
  [10, 'remote_reference'],
  [45, 'remote_reference'],
  [46, 'embedded'],
])('a C2PA store cut %i bytes into its first segment gives %s', async (kept, presence) => {
  const remote = xmpSegment(provenance('https://example.com/a.c2pa'));
  const store = `JP\0\x01${integer(1, 4)}${integer(990, 4)}jumb${integer(30, 4)}jumdc2pa\0\x11\0\x10\x80\0\0\xaa\0\x38\x9b\x71\x03c2pa\0`;

  expect(await detect(file(SOI, remote, `\xff\xeb${integer(1000, 2)}`, store.slice(0, kept)))).toMatchObject({
    status: 'error',
    c2pa: { presence },
    error_reason: 'damaged_structure',
  });
});
