import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { detect, findRefusal, isAiSystemName, isMarkable, mark, type Declaration } from '@imprinta/core';

/* Marker writing: the marked file is read back, all the rest of it is as it was, and a refusal has its reason. Every file is generated here. */

const NEWSCODES = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
const GENERATED = `${NEWSCODES}trainedAlgorithmicMedia`;
const EDITED = `${NEWSCODES}compositeWithTrainedAlgorithmicMedia`;
const CAPTURE = `${NEWSCODES}digitalCapture`;
const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const IPTC = 'http://iptc.org/std/Iptc4xmpExt/2008-02-29/';

/* A file is text with one character per byte. */

const utf8 = (text: string): string => Buffer.from(text).toString('latin1');
const integer = (value: number, length: number): string =>
  Array.from({ length }, (_, index) => String.fromCharCode((value / 256 ** (length - 1 - index)) & 0xff)).join('');
const littleEndian = (value: number, length = 4): string => [...integer(value, length)].reverse().join('');

const segment = (type: number, body: string): string => `\xff${String.fromCharCode(type)}${integer(body.length + 2, 2)}${body}`;
const xmpSegment = (xml: string): string => segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${xml}`);
const JFIF = segment(0xe0, 'JFIF\0\x01\x02');
/** Its offsets count from its own place, so what is after it must not move away from it. */
const PICTURE_INDEX = segment(0xe2, 'MPF\0MM\0\x2a\0\0\0\x08\0\0\0\0\0\0');
const EXIF = segment(0xe1, 'Exif\0\0MM\0\x2a\0\0\0\x08\0\0\0\0\0\0');
const SCAN = `${segment(0xdb, '\x01'.repeat(65))}\xff\xda\0\x02scan \xff\xe1 data\xff\xd9after`;
const jpeg = (...segments: string[]): string => `\xff\xd8${segments.join('')}${SCAN}`;

const pngChunk = (type: string, data: string): string =>
  integer(data.length, 4) + type + data + integer(crc32(Buffer.from(type + data, 'latin1')), 4);
const IDAT = pngChunk('IDAT', 'pixels') + pngChunk('IDAT', 'more');
const png = (before = '', after = ''): string =>
  `\x89PNG\r\n\x1a\n${pngChunk('IHDR', '\0\0\0\x01\0\0\0\x01\x08\0\0\0\0')}${before}${IDAT}${after}${pngChunk('IEND', '')}after`;
const itxt = (xml: string, fields = '\0\0\0\0'): string => pngChunk('iTXt', `XML:com.adobe.xmp\0${fields}${xml}`);
const deflated = (text: string): string => deflateSync(Buffer.from(text, 'latin1')).toString('latin1');
const text = (keyword: string, value: string): string => pngChunk('tEXt', `${keyword}\0${value}`);
const ztxt = (keyword: string, value: string): string => pngChunk('zTXt', `${keyword}\0\0${deflated(value)}`);
/** As ImageMagick writes it: hex in lines of 36 bytes. */
const profileText = (xml: string): string =>
  `\nxmp\n${String(xml.length).padStart(8)}\n${Buffer.from(xml, 'latin1').toString('hex').replace(/.{72}/g, '$&\n')}\n`;
const PROFILE = 'Raw profile type xmp';
const profile = (xml: string): string => ztxt(PROFILE, profileText(xml));
const XMP_KEYWORD = 'XML:com.adobe.xmp';

const riff = (type: string, data: string): string => type + littleEndian(data.length) + data + '\0'.repeat(data.length % 2);
const webp = (...chunks: string[]): string => `RIFF${littleEndian(4 + chunks.join('').length)}WEBP${chunks.join('')}`;
const vp8 = (width: number, height: number): string =>
  riff('VP8 ', `\x10\0\0\x9d\x01\x2a${littleEndian(width, 2)}${littleEndian(height, 2)}odd`);
const vp8l = (width: number, height: number, alpha = 0): string =>
  riff('VP8L', `\x2f${littleEndian(width - 1 + (height - 1) * 2 ** 14 + alpha * 2 ** 28)}`);
const vp8x = (flags: number, width: number, height: number): string =>
  riff('VP8X', littleEndian(flags) + littleEndian(width - 1, 3) + littleEndian(height - 1, 3));
const anmf = (x: number, y: number, width: number, height: number): string =>
  riff('ANMF', [x / 2, y / 2, width - 1, height - 1].map((value) => littleEndian(value, 3)).join('') + '\0\0\0\0' + vp8l(width, height));
const ANIM = riff('ANIM', '\0\0\0\0\0\0');
const webpExif = riff('EXIF', 'MM\0\x2a\0\0\0\x08\0\0\0\0\0\0');

/** A packet whose description has these attributes and this content, with blanks before its end as editors leave. */
const packet = (attributes = '', content = ''): string =>
  `<?xpacket begin="\xef\xbb\xbf" id="W5M0MpCehiHzreSzNTczkc9d"?>\r\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="${RDF}">` +
  `<rdf:Description rdf:about=""${attributes}>${content}</rdf:Description></rdf:RDF></x:xmpmeta>\n${' '.repeat(99)}\n<?xpacket end="w"?>`;
const NS = ` xmlns:Iptc4xmpExt="${IPTC}"`;
const TYPE = 'Iptc4xmpExt:DigitalSourceType';
const SYSTEM = 'Iptc4xmpExt:AISystemUsed';

const withBadCrc = (chunk: string): string => chunk.slice(0, -1) + String.fromCharCode(chunk.charCodeAt(chunk.length - 1) ^ 1);
const MIB = 1024 * 1024;

const blob = (bytes: string): Blob => new Blob([Buffer.from(bytes, 'latin1')]);
const declare = (origin: Declaration['origin'] = 'generated', aiSystem: string | null = null): Declaration => ({ origin, aiSystem });

/** The bytes of the marked file, once the detector has read it. */
async function marked(bytes: string, declaration = declare()): Promise<string> {
  const outcome = await mark(blob(bytes), declaration);
  if (outcome.outcome !== 'marked') throw new Error(JSON.stringify(outcome));
  expect(await detect(outcome.file)).toMatchObject({ status: declaration.origin, error: null });
  expect(await mark(outcome.file, declaration)).toEqual({ outcome: 'unchanged' });
  return Buffer.from(await outcome.file.arrayBuffer()).toString('latin1');
}

const refusal = async (bytes: string, declaration = declare('generated', 'Tool')): Promise<unknown> => {
  const outcome = await mark(blob(bytes), declaration);
  return outcome.outcome === 'refused' ? (outcome.existing ?? outcome.reason) : outcome.outcome;
};

/** The packet written in a file that had none. */
const newPacket = (uri: string, system = ''): string =>
  `<?xpacket begin="\xef\xbb\xbf" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="${RDF}">` +
  `<rdf:Description xmlns:rdf="${RDF}" rdf:about=""${NS} ${TYPE}="${uri}"${system}/></rdf:RDF></x:xmpmeta>\n<?xpacket end="w"?>`;

test('a JPEG without XMP gets a segment after APP0 and Exif, and a name is escaped', async () => {
  const comment = segment(0xfe, '');
  const written = newPacket(EDITED, ` ${SYSTEM}="${utf8('A &lt;&amp;&quot;&apos;&gt; ✓')}"`);

  expect(await marked(jpeg(JFIF, EXIF, comment), declare('edited', ' A <&"\'> ✓ '))).toBe(jpeg(JFIF, EXIF, xmpSegment(written), comment));
});

test('a JPEG with an index of pictures keeps them at the same distance from it', async () => {
  const added = xmpSegment(newPacket(GENERATED));
  expect(await marked(jpeg(EXIF, PICTURE_INDEX, EXIF))).toBe(jpeg(EXIF, added, PICTURE_INDEX, EXIF));
  expect(await marked(jpeg(PICTURE_INDEX, EXIF))).toBe(jpeg(added, PICTURE_INDEX, EXIF));
  const [before, after] = [packet(), packet().replace('<rdf:Description', `$&${NS} ${TYPE}="${GENERATED}"`)];
  expect(await marked(jpeg(xmpSegment(before), PICTURE_INDEX))).toBe(jpeg(xmpSegment(after), PICTURE_INDEX));
  // Nothing to write, so nothing moves.
  expect(await refusal(jpeg(PICTURE_INDEX, xmpSegment(after)), declare())).toBe('unchanged');
});

test('a PNG without XMP gets a chunk before the image data', async () => {
  const time = pngChunk('tIME', '1234567');
  expect(await marked(png(time, time))).toBe(png(time + itxt(newPacket(GENERATED)), time));
});

/** The attributes added to a description without the prefix. */
const ADDED = `${NS} ${TYPE}="${GENERATED}" ${SYSTEM}="Tool"`;
const CREATOR = '<dc:creator xmlns:dc="http://purl.org/dc/elements/1.1/">\r\n<rdf:Seq><rdf:li>Zo\xc3\xab &amp; <![CDATA[<b>]]></rdf:li></rdf:Seq></dc:creator>';
const bare = (content: string): string => `<rdf:RDF xmlns:rdf="${RDF}">${content}</rdf:RDF>`;
const NEW_DESCRIPTION = `<rdf:Description xmlns:rdf="${RDF}" rdf:about=""${ADDED}/>`;

test.each([
  ['a description', packet('', CREATOR), packet('', CREATOR).replace('<rdf:Description', `$&${ADDED}`)],
  [
    'a description that knows the prefix',
    packet(`${NS} ${SYSTEM}='Tool'`),
    packet(`${NS} ${SYSTEM}='Tool'`).replace('<rdf:Description', `$& ${TYPE}="${GENERATED}"`),
  ],
  [
    'a prefix that means something else',
    packet(' xmlns:Iptc4xmpExt="urn:x" Iptc4xmpExt:AISystemUsed="other"'),
    packet(' xmlns:Iptc4xmpExt="urn:x" Iptc4xmpExt:AISystemUsed="other"').replace(
      '<rdf:Description',
      `$& xmlns:Iptc4xmpExt2="${IPTC}" Iptc4xmpExt2:DigitalSourceType="${GENERATED}" Iptc4xmpExt2:AISystemUsed="Tool"`,
    ),
  ],
  [
    'markup that looks like a tag, and a description of something else',
    `<!--> <rdf:Description> --><?x <rdf:Description ?>${bare(`<a t="/>">><rdf:Description/></a><![CDATA[<b>]]><rdf:Description\nt='">'/>`)}`,
    `<!--> <rdf:Description> --><?x <rdf:Description ?>${bare(`<a t="/>">><rdf:Description/></a><![CDATA[<b>]]><rdf:Description${ADDED}\nt='">'/>`)}`,
  ],
  ['no description', bare(' '), bare(`${NEW_DESCRIPTION} `)],
  ['an empty rdf:RDF', `<rdf:RDF xmlns:rdf="${RDF}" />`, `<rdf:RDF xmlns:rdf="${RDF}" >${NEW_DESCRIPTION}</rdf:RDF>`],
  [
    'blank properties, which are filled in',
    packet(`${NS} ${SYSTEM}=' '`, `<${TYPE} xml:lang="en" xmlns:q="urn:q" />`),
    packet(`${NS} ${SYSTEM}='Tool'`, `<${TYPE} xml:lang="en" xmlns:q="urn:q" >${GENERATED}</${TYPE}>`),
  ],
])('an existing packet keeps every character: %s', async (_case, before, after) => {
  const declaration = declare('generated', 'Tool');
  expect(await marked(jpeg(EXIF, segment(0xe2, 'ICC'), xmpSegment(before)), declaration)).toBe(
    jpeg(EXIF, segment(0xe2, 'ICC'), xmpSegment(after)),
  );
  // After the image data, compressed and with a language: only the compression goes.
  expect(await marked(png('', itxt(deflated(before), '\x01\0en\0XMP\0')), declaration)).toBe(png('', itxt(after, '\0\0en\0XMP\0')));
  expect(await marked(webp(vp8x(0x04, 4, 3), riff('XMP ', before), vp8(4, 3)), declaration)).toBe(
    webp(vp8x(0x04, 4, 3), riff('XMP ', after), vp8(4, 3)),
  );
});

const FRAMES = [ANIM, anmf(0, 0, 4, 4), anmf(2, 2, 2, 2)];
const [ICC, ALPH, UNKNOWN] = [riff('ICCP', 'icc'), riff('ALPH', '\0abc'), riff('ABCD', 'unknown')];

test.each([
  ['simple, lossy', [vp8(4, 3)], [vp8x(0x04, 4, 3), vp8(4, 3)], []],
  ['simple, lossy with scaling bits', [vp8(0x4004, 0xc003)], [vp8x(0x04, 4, 3), vp8(0x4004, 0xc003)], []],
  ['simple, lossless', [vp8l(300, 2)], [vp8x(0x04, 300, 2), vp8l(300, 2)], []],
  ['simple, lossless with alpha', [vp8l(16384, 16384, 1)], [vp8x(0x14, 16384, 16384), vp8l(16384, 16384, 1)], []],
  [
    'extended, ICC, alpha, EXIF and an unknown chunk',
    [vp8x(0x38, 4, 3), ICC, ALPH, vp8(4, 3), webpExif, UNKNOWN],
    [vp8x(0x3c, 4, 3), ICC, ALPH, vp8(4, 3), webpExif],
    [UNKNOWN],
  ],
  ['extended, reserved bits', [vp8x(0xabcdefc1, 4, 3), vp8(4, 3)], [vp8x(0xabcdefc5, 4, 3), vp8(4, 3)], []],
  ['animated', [vp8x(0x12, 4, 4), ...FRAMES], [vp8x(0x16, 4, 4), ...FRAMES], []],
])('a WebP gets an XMP chunk and its flag: %s', async (_case, chunks, before, after) => {
  // A packet of even and of odd length.
  for (const name of ['Tool', 'Tools']) {
    expect(await marked(webp(...chunks), declare('generated', name))).toBe(
      webp(...before, riff('XMP ', newPacket(GENERATED, ` ${SYSTEM}="${name}"`)), ...after),
    );
  }
});

test('values already there are never written twice nor replaced', async () => {
  const withXmp = (attributes: string, content = ''): string => jpeg(xmpSegment(packet(NS + attributes, content)));
  const same = withXmp('', `<${TYPE} rdf:resource="${GENERATED}/"/><${SYSTEM}> DALL-E\n</${SYSTEM}>`);

  expect(await refusal(same, declare())).toBe('unchanged');
  expect(await refusal(same, declare('generated', 'DALL-E'))).toBe('unchanged');
  expect(await refusal(same, declare('generated', 'dall-e'))).toBe('DALL-E');
  expect(await refusal(same, declare('edited'))).toBe(`${GENERATED}/`);
  // The file already says it is generated, but not everything asked for.
  expect(await refusal(withXmp(` ${TYPE}="${GENERATED}"`))).toBe('already_marked_without_name');

  expect(await refusal(withXmp(` ${TYPE}="${CAPTURE}"`))).toBe(CAPTURE);
  expect(await refusal(withXmp('', `<a><rdf:Description ${SYSTEM}="Inner"/></a>`))).toBe('Inner');
  // A name in the file is no conflict when none is declared.
  expect(await marked(withXmp(` ${SYSTEM}="Kling"`))).toContain('"Kling"');

  // What is after many blanks still counts, and is not kept whole.
  const long = `${GENERATED}${' '.repeat(5000)}x`;
  expect(await refusal(withXmp('', `<${TYPE}>${long}</${TYPE}>`))).toBe(`${long.slice(0, 255)}…`);
  expect(await refusal(withXmp('', `<${SYSTEM}>${' '.repeat(5000)}Other</${SYSTEM}>`))).toBe('Other');
});

test('the name is said to be missing only when it was asked for and is not there', async () => {
  const parameters = pngChunk('tEXt', 'parameters\0a cat\nSteps: 20, Sampler: Euler, Seed: 1');
  expect(await refusal(png(parameters), declare())).toBe('already_marked');
  expect(await refusal(png(parameters), declare('edited', 'Tool'))).toBe('already_marked');
  expect(await refusal(png(parameters + itxt(packet(`${NS} ${SYSTEM}="Tool"`))))).toBe('already_marked');
});

test('a packet may declare UTF-8', async () => {
  const BOM = '\xef\xbb\xbf';
  for (const start of ['', BOM, '<?xml version="1.0"?>', '<?xml version="1.0" encoding="UTF-8"?>', `${BOM}<?xml version='1.0' encoding='utf-8'?>`]) {
    await marked(jpeg(xmpSegment(start + packet())), declare('generated', 'Génie'));
  }
});

const valued = (property: string, value: string): string => packet(NS, `<${property}>${value}</${property}>`);

test.each<[name: string, chunks: string, existing: string]>([
  ['a profile', profile(valued(TYPE, CAPTURE)), CAPTURE],
  ['a profile beside an iTXt packet', itxt(packet()) + profile(valued(TYPE, CAPTURE)), CAPTURE],
  ['the other origin in a profile', profile(valued(TYPE, EDITED)), EDITED],
  ['another AI system in a profile', profile(valued(SYSTEM, 'Kling')), 'Kling'],
  ['a packet in tEXt', text(XMP_KEYWORD, valued(TYPE, CAPTURE)), CAPTURE],
  ['a packet in zTXt', ztxt(XMP_KEYWORD, valued(SYSTEM, 'Kling')), 'Kling'],
  ['a property chunk', text(TYPE, CAPTURE), CAPTURE],
  ['an unknown URI', text(TYPE, 'https://example.com/x'), 'https://example.com/x'],
  ['the second of two chunks', text(TYPE, GENERATED) + ztxt(TYPE, CAPTURE), CAPTURE],
  ['another AI system in iTXt', pngChunk('iTXt', `${SYSTEM}\0\x01\0\0\0${deflated(utf8('Génie'))}`), 'Génie'],
  ['a Latin-1 name', text(SYSTEM, 'G\xe9nie'), 'Génie'],
  ['the same value, then more text', text(TYPE, `${GENERATED}${' '.repeat(5000)}x`), `${GENERATED}${' '.repeat(5000)}`.slice(0, 255) + '…'],
])('a different value outside the iTXt packet of a PNG is refused and shown: %s', async (_case, chunks, existing) => {
  // Before the image data and after it.
  expect(await refusal(png(chunks))).toBe(existing);
  expect(await refusal(png('', chunks))).toBe(existing);
});

test('a value outside the iTXt packet of a PNG is not written twice, and every chunk stays', async () => {
  const [type, system] = [text(TYPE, GENERATED), text(SYSTEM, 'Tool')];
  const declaration = declare('generated', 'Tool');
  expect(await refusal(png(type, system), declaration)).toBe('unchanged');
  expect(await refusal(png(profile(valued(TYPE, GENERATED))), declare())).toBe('unchanged');
  expect(await refusal(png(profile(valued(SYSTEM, 'Tool')) + ztxt(XMP_KEYWORD, valued(TYPE, GENERATED))), declaration)).toBe('unchanged');
  // The file already says it is generated, as with one packet.
  expect(await refusal(png(profile(valued(TYPE, GENERATED))), declaration)).toBe('already_marked_without_name');

  // Only what is missing everywhere is added, in the iTXt packet.
  const added = itxt(newPacket(GENERATED));
  for (const place of [system, profile(valued(SYSTEM, 'Tool')), ztxt(XMP_KEYWORD, valued(SYSTEM, 'Tool'))]) {
    expect(await marked(png(place, place === system ? place : ''), declaration)).toBe(png(place + added, place === system ? place : ''));
  }
  const filled = packet().replace('<rdf:Description', `$&${NS} ${TYPE}="${GENERATED}"`);
  expect(await marked(png(itxt(packet()) + system), declaration)).toBe(png(itxt(filled) + system));

  // Blank values, other keywords and other damaged chunks are no obstacle.
  const others = text(TYPE, ' ') + text(TYPE.toLowerCase(), CAPTURE) + withBadCrc(text('xmp:CreatorTool', 'x')) + withBadCrc(text('Comment', 'x'));
  expect(await marked(png(others))).toBe(png(others + added));
});

const over = (chunks: string): Promise<unknown> => refusal(png(chunks), declare('generated', 'Tool'));
const within = (chunks: string): Promise<string> => marked(png(chunks), declare('generated', 'Tool'));

test('the limit on the property chunks of a PNG is exact', async () => {
  await within(text(SYSTEM, 'Tool').repeat(32));
  expect(await over(text(SYSTEM, 'Tool').repeat(32) + text(TYPE, ' '))).toBe('too_large');
});

// One test for each, as a slow CI runner takes seconds.
test.each([
  ['tEXt', text],
  ['zTXt', ztxt],
])('the limits of a PNG outside its iTXt packet are exact: %s', async (_type, make) => {
  await within(make(SYSTEM, 'Tool'.padEnd(65_536)));
  expect(await over(make(SYSTEM, 'Tool'.padEnd(65_537)))).toBe('too_large');
  await within(make(XMP_KEYWORD, packet().padEnd(MIB)));
  // Blank up to the limit, and what is after it is not known.
  expect(await over(make(XMP_KEYWORD, ' '.repeat(MIB) + valued(TYPE, CAPTURE)))).toBe('too_large');
  await within(make(PROFILE, profileText(packet().padEnd(MIB))));
  expect(await over(make(PROFILE, profileText(packet().padEnd(MIB + 1))))).toBe('too_large');
});

test('writing is for a JPEG, a PNG or a WebP that is not already detected as generated or edited', async () => {
  const offered = async (bytes: string): Promise<boolean> => isMarkable(blob(bytes), await detect(blob(bytes)));
  const review = text('Software', 'Midjourney');
  for (const bytes of [jpeg(), png(), webp(vp8(4, 3)), png(review)]) expect(await offered(bytes)).toBe(true);

  const [generated, edited] = [GENERATED, EDITED].map((uri) => png(text(TYPE, uri)));
  const heic = `${integer(16, 4)}ftypheic\0\0\0\0`;
  for (const bytes of [generated, edited, heic, 'GIF89a\0\0\0\0\0\0', '']) expect(await offered(bytes ?? '')).toBe(false);
});

test('a value in many nested pieces is read and cut as one', async () => {
  // Text in many pieces, as an engine may keep each of them.
  const chain = `<i:AISystemUsed>`.repeat(240) + 'T<a/>'.repeat(256) + '</i:AISystemUsed>'.repeat(240);
  const nested = packet(` xmlns:i="${IPTC}"`, chain.repeat(5));
  expect(await refusal(png(itxt(deflated(nested), '\x01\0\0\0') + profile(nested) + ztxt(XMP_KEYWORD, nested)))).toBe(`${'T'.repeat(255)}…`);
});

test('a value across two stretches of a long packet is read whole', async () => {
  const start = packet(NS, `<${TYPE}>`).indexOf(`<${TYPE}>`);
  const long = packet(NS, `${' '.repeat(64 * 1024 - start - 40)}<${TYPE}>${CAPTURE}</${TYPE}>`);
  expect(await refusal(png(itxt(long)))).toBe(CAPTURE);
});

const XMP = xmpSegment(packet());
const NOTE = 'xmlns:xmpNote="http://ns.adobe.com/xmp/note/"';
const REMOTE = ' xmlns:dcterms="http://purl.org/dc/terms/" dcterms:provenance="https://example.com/m.c2pa"';
const JUMBF = segment(0xeb, `JP\x02\x11${'\0'.repeat(8)}`);

test.each<[name: string, bytes: string, reason: string]>([
  ['a GIF', 'GIF89a\0\0\0\0\0\0', 'unsupported_format'],
  ['an empty file', '', 'unsupported_format'],
  ['HEIC', `${integer(16, 4)}ftypheic\0\0\0\0`, 'unsupported_format'],
  ['a file generated by other markers', png(pngChunk('tEXt', 'parameters\0a cat\nSteps: 20, Sampler: Euler, Seed: 1')), 'already_marked_without_name'],

  ['JPEG with JUMBF', jpeg(JUMBF), 'c2pa'],
  ['JPEG cut before its scan, with JUMBF', `\xff\xd8${JFIF}${JUMBF}`, 'c2pa'],
  ['JPEG cut inside its JUMBF', `\xff\xd8${JFIF}${JUMBF.slice(0, -4)}`, 'c2pa'],
  ['PNG with a store', png(pngChunk('caBX', 'jumb')), 'c2pa'],
  ['WebP with a store', webp(vp8x(0, 4, 3), vp8(4, 3), riff('C2PA', 'jumb')), 'c2pa'],
  ['a Remote manifest reference', jpeg(xmpSegment(packet(REMOTE))), 'c2pa'],

  ['an Extended XMP segment', jpeg(XMP, segment(0xe1, `http://ns.adobe.com/xmp/extension/\0${'A'.repeat(40)}`)), 'extended_xmp'],
  ['HasExtendedXMP', jpeg(xmpSegment(packet(` ${NOTE} xmpNote:HasExtendedXMP="A"`))), 'extended_xmp'],
  ['HasExtendedXMP as an element', png(itxt(packet('', `<xmpNote:HasExtendedXMP ${NOTE}>A</xmpNote:HasExtendedXMP>`))), 'extended_xmp'],
  ['two JPEG packets', jpeg(XMP, XMP), 'multiple_packets'],
  ['two PNG packets', png(itxt(packet()), itxt(packet())), 'multiple_packets'],
  ['two WebP packets', webp(vp8x(4, 4, 3), vp8(4, 3), riff('XMP ', packet()), riff('XMP ', packet())), 'multiple_packets'],

  ['JPEG length past the end', '\xff\xd8\xff\xe1\xff\xf0abcdef', 'malformed'],
  ['JPEG length below 2', `\xff\xd8\xff\xe0\0\x01${SCAN}`, 'malformed'],
  ['JPEG without image data', `\xff\xd8${JFIF}\xff\xd9`, 'malformed'],
  ['XMP with an entity', jpeg(xmpSegment(`<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]>${packet()}`)), 'malformed'],
  ['XMP that is not XML', jpeg(xmpSegment('<x:xmpmeta><rdf:RDF')), 'malformed'],
  ['XMP without rdf:RDF', jpeg(xmpSegment('<x:xmpmeta xmlns:x="adobe:ns:meta/"/>')), 'malformed'],
  ['a blank property with structure', jpeg(xmpSegment(packet(NS, `<${SYSTEM}><rdf:Seq/></${SYSTEM}>`))), 'unfillable'],
  // RDF allows no text in these: our detector would read it, a strict reader would not.
  ...['rdf:parseType="Resource"', 'rdf:nodeID="a"', 'rdf:value=""', 'rdf:resource=""', `${TYPE}=""`, 'plain="x"'].map(
    (attribute): [string, string, string] =>
      [`a blank property with ${attribute}`, jpeg(xmpSegment(packet(NS, `<${TYPE} ${attribute}/>`))), 'unfillable'],
  ),
  ['a property blank in two elements', jpeg(xmpSegment(packet(NS, `<${TYPE}/><${TYPE}></${TYPE}>`))), 'unfillable'],
  ['a property blank in an attribute and an element', jpeg(xmpSegment(packet(`${NS} ${SYSTEM}=""`, `<${SYSTEM}/>`))), 'unfillable'],
  ['a packet that says it is Latin-1', jpeg(xmpSegment(`<?xml version="1.0" encoding="ISO-8859-1"?>${packet()}`)), 'other_encoding'],
  ['a packet that says it is US-ASCII but is not', jpeg(xmpSegment(`<?xml version="1.0" encoding="US-ASCII"?>${packet('', CREATOR)}`)), 'other_encoding'],
  ['JPEG whose index of pictures is before its XMP', jpeg(EXIF, PICTURE_INDEX, XMP), 'picture_index'],
  ['PNG chunk length past the end', '\x89PNG\r\n\x1a\n\0\0\xff\xffIHDR', 'malformed'],
  ['PNG without IEND', png().slice(0, -17), 'malformed'],
  ['PNG without IDAT', `\x89PNG\r\n\x1a\n${pngChunk('IEND', '')}`, 'malformed'],
  ['PNG packet with a wrong CRC', png(withBadCrc(itxt(packet()))), 'malformed'],
  ['PNG packet with corrupt zlib data', png(itxt('not zlib at all', '\x01\0\0\0')), 'malformed'],
  ['PNG packet cut short', png(itxt(deflated(packet()).slice(0, -8), '\x01\0\0\0')), 'malformed'],

  ['two profiles', png(profile(packet()), text(PROFILE, profileText(packet()))), 'multiple_packets'],
  ['two packets outside iTXt', png(text(XMP_KEYWORD, packet()), ztxt(XMP_KEYWORD, packet())), 'multiple_packets'],
  ['a profile with a Remote manifest reference', png(profile(packet(REMOTE))), 'c2pa'],
  ['the same past the caps of the detector', png(text('Software', 'x').repeat(256) + profile(packet(REMOTE))), 'c2pa'],
  ['a profile with HasExtendedXMP', png(profile(packet(` ${NOTE} xmpNote:HasExtendedXMP="A"`))), 'extended_xmp'],
  ['a DTD in zTXt', png(ztxt(XMP_KEYWORD, `<!DOCTYPE x>${packet()}`)), 'malformed'],
  ['a profile with a wrong CRC', png(withBadCrc(profile(packet()))), 'malformed'],
  ['a profile with corrupt zlib data', png(pngChunk('zTXt', `${PROFILE}\0\0not zlib at all`)), 'malformed'],
  ['a profile cut short', png(pngChunk('zTXt', `${PROFILE}\0\0${deflated(profileText(packet())).slice(0, -8)}`)), 'malformed'],
  ['a profile with invalid hex', png(text(PROFILE, '\nxmp\n       2\n3cZZ\n')), 'malformed'],
  ['a packet in tEXt with a wrong CRC', png(withBadCrc(text(XMP_KEYWORD, packet()))), 'malformed'],
  ['a property with a wrong CRC', png(withBadCrc(text(TYPE, GENERATED))), 'malformed'],
  ['a property with corrupt zlib data', png(pngChunk('zTXt', `${SYSTEM}\0\0not zlib at all`)), 'malformed'],
  ['a property cut short', png(pngChunk('zTXt', `${SYSTEM}\0\0${deflated('Tool').slice(0, -5)}`)), 'malformed'],

  ['JPEG packet that no longer fits', jpeg(xmpSegment(packet('', ' '.repeat(65_000)))), 'too_large'],
  ['PNG packet over the cap', png(itxt(' '.repeat(MIB + 1))), 'too_large'],
  ['PNG packet over the cap once inflated', png(itxt(deflated(' '.repeat(MIB + 1)), '\x01\0\0\0')), 'too_large'],
  ['WebP packet over the cap', webp(vp8x(4, 4, 3), vp8(4, 3), riff('XMP ', ' '.repeat(MIB + 1))), 'too_large'],

  ['WebP cut short', webp(vp8(4, 3)).slice(0, -2), 'malformed'],
  ['WebP with bytes after the RIFF', `${webp(vp8(4, 3))}\0\0`, 'malformed'],
  ['WebP without chunks', webp(), 'malformed'],
  ['WebP chunk past the RIFF', webp(vp8x(0, 4, 3), `VP8 ${littleEndian(0xffffffff)}x`), 'malformed'],
  ['WebP chunk without its padding', webp(vp8(4, 3).slice(0, -1)), 'malformed'],
  ['WebP cut in a chunk header', webp(vp8(4, 3), 'EXIF'), 'malformed'],
  ['WebP with more chunks than are walked', webp(vp8x(0, 4, 3), riff('ABCD', '').repeat(16_382), vp8(4, 3)), 'malformed'],
  ['WebP without an image', webp(vp8x(0, 4, 3)), 'malformed'],
  ['WebP with two images', webp(vp8x(0, 4, 3), vp8(4, 3), vp8(4, 3)), 'malformed'],
  ['simple WebP with EXIF', webp(vp8(4, 3), webpExif), 'malformed'],
  ['VP8X too short', webp(riff('VP8X', '\0'.repeat(8)), vp8(1, 1)), 'malformed'],
  ['VP8X not first', webp(vp8(4, 3), vp8x(0, 4, 3)), 'malformed'],
  ['canvas of another width', webp(vp8x(0, 5, 3), vp8(4, 3)), 'malformed'],
  ['canvas of another height', webp(vp8x(0, 4, 4), vp8l(4, 3)), 'malformed'],
  ['animated without its flag', webp(vp8x(0, 4, 4), ...FRAMES), 'malformed'],
  ['animated without ANIM', webp(vp8x(2, 4, 4), anmf(0, 0, 4, 4)), 'malformed'],
  ['animated without frames', webp(vp8x(2, 4, 4), ANIM), 'malformed'],
  ['animated with an image', webp(vp8x(2, 4, 4), ...FRAMES, vp8(4, 4)), 'malformed'],
  ['frame past the canvas', webp(vp8x(2, 4, 4), ANIM, anmf(2, 0, 3, 4)), 'malformed'],
  ['frame below the canvas', webp(vp8x(2, 4, 4), ANIM, anmf(0, 2, 4, 3)), 'malformed'],
  ['frame too short', webp(vp8x(2, 4, 4), ANIM, riff('ANMF', '\0'.repeat(14))), 'malformed'],
  ['VP8 too short', webp(riff('VP8 ', '\x10\0\0\x9d\x01\x2a\x04\0')), 'malformed'],
  ['VP8 not a key frame', webp(riff('VP8 ', '\x11\0\0\x9d\x01\x2a\x04\0\x03\0')), 'malformed'],
  ['VP8 without its start code', webp(riff('VP8 ', '\x10\0\0\x9d\x01\x2b\x04\0\x03\0')), 'malformed'],
  ['VP8 of no width', webp(vp8(0, 3)), 'malformed'],
  ['VP8L without its signature', webp(riff('VP8L', '\x2e\0\0\0\0')), 'malformed'],
  ['VP8L of another version', webp(riff('VP8L', '\x2f\0\0\0\x20')), 'malformed'],
])('%s is refused', async (_case, bytes, reason) => {
  expect(await mark(blob(bytes), declare('generated', 'Tool'))).toEqual({ outcome: 'refused', reason, existing: null });
  // The same is known before any declaration, unless it is only the name that is refused.
  const nameless = await mark(blob(bytes), declare());
  expect(await findRefusal(blob(bytes), await detect(blob(bytes)))).toEqual(nameless.outcome === 'refused' ? nameless : null);
});

/** What is refused whatever is declared, before anything is. */
const known = async (bytes: string): Promise<unknown> => {
  const found = await findRefusal(blob(bytes), await detect(blob(bytes)));
  return found && (found.existing ?? found.reason);
};

test('a refusal that no declaration changes is known before one is made', async () => {
  // It shows the value when it is the reason. No origin is the one of a camera.
  expect(await known(jpeg(xmpSegment(packet(`${NS} ${TYPE}="${CAPTURE}"`))))).toBe(CAPTURE);
  expect(await known(png(pngChunk('tEXt', 'parameters\0a cat\nSteps: 20, Sampler: Euler, Seed: 1')))).toBe('already_marked');
  const gone = blob(jpeg());
  const detected = await detect(gone);
  gone.slice = () => Object.assign(new Blob([]), { arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) });
  expect(await findRefusal(gone, detected)).toEqual({ outcome: 'refused', reason: 'unreadable', existing: null });
});

test('a refusal that depends on the declaration is not told before it', async () => {
  // Another name, or a name where there is no place for one: without a name these are marked.
  const [named, unfillable] = [` ${SYSTEM}="Kling"`, ` ${SYSTEM}=""`].map((attribute) => jpeg(xmpSegment(packet(NS + attribute, `<${SYSTEM}/>`))));
  for (const [bytes, reason] of [[named, 'Kling'], [unfillable, 'unfillable']] as const) {
    expect(await known(bytes ?? '')).toBeNull();
    expect(await refusal(bytes ?? '')).toBe(reason);
    await marked(bytes ?? '');
  }
  // The same origin is already there, and the other one is refused.
  expect(await known(jpeg(xmpSegment(packet(`${NS} ${TYPE}="${GENERATED}"`))))).toBeNull();
  // Room for the shorter of the two origins only.
  const [short, long] = [declare('generated'), declare('edited')];
  const added = `${NS} ${TYPE}="${GENERATED}"`.length;
  const full = jpeg(xmpSegment(packet().padEnd(65_533 - 'http://ns.adobe.com/xap/1.0/\0'.length - added)));
  expect([await refusal(full, short), await refusal(full, long), await known(full)]).toEqual(['marked', 'too_large', null]);
  for (const bytes of [jpeg(), png(), webp(vp8(4, 3))]) expect(await known(bytes)).toBeNull();
});

test('the caps let through what is just within them', async () => {
  // The new XMP is the last chunk the detector walks.
  await marked(webp(vp8x(0, 4, 3), riff('ABCD', '').repeat(16_381), vp8(4, 3)));
  await marked(webp(vp8x(4, 4, 3), vp8(4, 3), riff('XMP ', ' '.repeat(MIB))));
});

test('a source that can no longer be read is a refusal', async () => {
  const gone = blob(jpeg());
  gone.slice = () => Object.assign(new Blob([]), { arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) });
  expect(await mark(gone, declare())).toMatchObject({ outcome: 'refused', reason: 'unreadable' });
});

test('the name of an AI system is plain text of at most 200 bytes', async () => {
  for (const name of ['é'.repeat(100), ' DALL-E 3 ']) expect(isAiSystemName(name)).toBe(true);
  for (const name of ['', ' ', 'é'.repeat(101), 'a\nb', 'a\x1bb', '\ud800', '\uffff']) expect(isAiSystemName(name)).toBe(false);
  await expect(mark(blob(jpeg()), declare('generated', 'a\nb'))).rejects.toThrow(RangeError);
});
