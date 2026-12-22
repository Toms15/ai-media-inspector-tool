import { expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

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
  Uint8Array.from(parts.join(''), (character) => character.charCodeAt(0));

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

test.each([
  ['declares a DTD', `<!DOCTYPE x>${generatedPacket}`],
  ['declares entities', `<!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]>${generatedPacket}`],
  ['uses an undeclared entity', packet(`ext:DigitalSourceType="${GENERATED}"`, '&a;')],
  ['uses an undeclared prefix', packet(`ext:DigitalSourceType="${GENERATED}" no:x=""`)],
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
