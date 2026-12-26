import { crc32 } from 'node:zlib';
import { expect, test } from 'vitest';
import { applySignatureOutcome, detect } from '@ai-media-inspector/core';

/* C2PA manifest stores the corpus does not cover. Every file is generated here, as text with one character per byte. */

const file = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(Buffer.from(text, 'latin1'));

const utf8 = (text: string): string => Buffer.from(text).toString('latin1');

/** An unsigned big-endian integer of `length` bytes. */
const integer = (value: number | bigint, length: number): string =>
  Buffer.from(BigInt(value).toString(16).padStart(length * 2, '0'), 'hex').toString('latin1');

/* CBOR and JSON */

const head = (major: number, value: number): string =>
  value < 24 ? String.fromCharCode(major * 32 + value) : String.fromCharCode(major * 32 + 26) + integer(value, 4);

const text = (value: string): string => head(3, value.length) + value;
const list = (...items: string[]): string => head(4, items.length) + items.join('');
/** A map, from its keys and their values already encoded. */
const map = (entries: Record<string, string>): string =>
  head(5, Object.keys(entries).length) + Object.entries(entries).map(([key, value]) => text(key) + value).join('');

/* JUMBF */

const box = (type: string, content: string, length = 8 + content.length): string => integer(length, 4) + type + content;

const superbox = (code: string, label: string, ...boxes: string[]): string =>
  box('jumb', box('jumd', `${code}\0\x11\0\x10\x80\0\0\xaa\0\x38\x9b\x71\x03${label}\0`) + boxes.join(''));

const cborAssertion = (label: string, cbor: string): string => superbox('cbor', label, box('cbor', cbor));
const jsonAssertion = (label: string, json: string): string => superbox('json', label, box('json', json));

const claim = (cbor: string): string => superbox('c2cl', 'c2pa.claim.v2', box('cbor', cbor));

const manifest = (label: string, assertions: string[], claimBox = claim(map({}))): string =>
  superbox('c2ma', label, superbox('c2as', 'c2pa.assertions', ...assertions), claimBox);

const storeOf = (...manifests: string[]): string => superbox('c2pa', 'c2pa', ...manifests);

const action = (source: string): string => map({ digitalSourceType: text(source) });
const actions = (...sources: string[]): string =>
  cborAssertion('c2pa.actions.v2', map({ actions: list(...sources.map(action)) }));

const ingredient = (relationship: string, label: string): string =>
  cborAssertion(
    'c2pa.ingredient.v3',
    map({ title: text('SECRET'), relationship: text(relationship), activeManifest: map({ url: text(`self#jumbf=/c2pa/${label}`) }) }),
  );

/* Images */

const IPTC = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
const GENERATED = `${IPTC}trainedAlgorithmicMedia`;
const EDITED = `${IPTC}compositeWithTrainedAlgorithmicMedia`;
const CAMERA = `${IPTC}digitalCapture`;

const XMP =
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
  `xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" ext:DigitalSourceType="${EDITED}"/></rdf:RDF>`;

const littleEndian = (value: number): string => [...integer(value, 4)].reverse().join('');

const riffChunk = (type: string, body: string): string =>
  `${type}${littleEndian(body.length)}${body}${body.length % 2 ? '\0' : ''}`;

/** The simplest image that holds a store: a WebP. */
const webp = (...chunks: string[]): Uint8Array<ArrayBuffer> =>
  file(`RIFF${littleEndian(4 + chunks.join('').length)}WEBP${chunks.join('')}`);
const image = (store: string): Uint8Array<ArrayBuffer> => webp(riffChunk('C2PA', store));

/** What a store with one manifest gives. */
const detectManifest = (assertions: string[], claimBox?: string) => detect(image(storeOf(manifest('active', assertions, claimBox))));

const STORE = storeOf(manifest('active', [actions(GENERATED)]));
const READ = { status: 'generated', error: null, c2pa: { presence: 'embedded', readable: true }, signature_state: 'not_verified' };
const UNREADABLE = { presence: 'embedded', readable: false, remote_manifest_uri: null };
const damagedBy = (reason: string) => ({
  status: 'error',
  signals: [],
  tool: null,
  c2pa: UNREADABLE,
  signature_state: 'not_verified',
  error: 'failed',
  error_reason: reason,
});

/* Finding the store */

const segment = (type: number, body: string): string => `\xff${String.fromCharCode(type)}${integer(body.length + 2, 2)}${body}`;

/** The APP11 segments of a box, `size` bytes of its content in each. */
const app11 = (store: string, { number = 1, size = 100, header = store.slice(0, 8) } = {}): string[] =>
  Array.from({ length: Math.ceil((store.length - 8) / size) }, (_, index) =>
    segment(0xeb, `JP${integer(number, 2)}${integer(index + 1, 4)}${header}${store.slice(8 + index * size, 8 + (index + 1) * size)}`),
  );

const renumbered = (part: string, sequence: number): string => part.slice(0, 8) + integer(sequence, 4) + part.slice(12);

const XMP_SEGMENT = segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${XMP}`);
const jpeg = (...segments: string[]): Uint8Array<ArrayBuffer> => file(`\xff\xd8${segments.join('')}\xff\xda`);
const otherJumbf = jsonAssertion('other', '{}');

test.each([
  ['in any order', app11(STORE).toReversed()],
  ['among those of another JUMBF box', [...app11(otherJumbf, { number: 2, size: 20 }), ...app11(STORE)].toSorted(() => -1)],
  ['beside APP11 of another use', [segment(0xeb, 'HDR_RI'), ...app11(STORE), segment(0xeb, 'JP')]],
])('a store is read from APP11 segments %s', async (_order, segments) => {
  expect(await detect(jpeg(...segments))).toMatchObject(READ);
});

const extendedXmp = (): string[] => {
  const guid = '0123456789ABCDEF'.repeat(2);
  const naming = XMP.replace(/ext:DigitalSourceType="[^"]*"/, `xmlns:n="http://ns.adobe.com/xmp/note/" n:HasExtendedXMP="${guid}"`);
  return [
    segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${naming}`),
    segment(0xe1, `http://ns.adobe.com/xmp/extension/\0${guid}${integer(XMP.length, 4)}${integer(0, 4)}${XMP}`),
  ];
};

test.each([
  ['disagree on its length', [...app11(STORE).slice(0, -1), ...app11(STORE, { header: `${integer(9, 4)}jumb` }).slice(-1)], 'damaged_c2pa'],
  ['skip a number', [...app11(STORE).slice(0, -1), renumbered(app11(STORE).at(-1) ?? '', 99)], 'damaged_c2pa'],
  ['give a length over the cap', app11(STORE, { header: `${integer(4 * 1024 * 1024 + 1, 4)}jumb` }), 'over_limit'],
  ['give a 64-bit length', app11(STORE.slice(0, 8) + integer(STORE.length + 8, 8) + STORE.slice(8), { header: `${integer(1, 4)}jumb` }), 'damaged_c2pa'],
  ['hold two stores', [...app11(STORE), ...app11(STORE, { number: 2 })], 'several_c2pa_stores'],
])('APP11 segments that %s are damage, and hide no XMP', async (_problem, segments, reason) => {
  expect(await detect(jpeg(...segments))).toMatchObject(damagedBy(reason));
  for (const xmp of [[XMP_SEGMENT], extendedXmp()]) {
    expect(await detect(jpeg(...segments, ...xmp))).toMatchObject({
      status: 'edited',
      c2pa: UNREADABLE,
      error: 'partial_read',
      error_reason: reason,
    });
  }
});

test('a caBX chunk is read up to its cap, and one over it is damage', async () => {
  const chunk = (type: string, body: string): string =>
    integer(body.length, 4) + type + body + integer(crc32(Buffer.from(type + body, 'latin1')), 4);
  const png = (body: string) => file(`\x89PNG\r\n\x1a\n${chunk('caBX', body)}${chunk('IEND', '')}`);
  const cap = 4 * 1024 * 1024;

  expect(await detect(png(STORE.padEnd(cap, '\0')))).toMatchObject(READ);
  expect(await detect(png(STORE.padEnd(cap + 1, '\0')))).toMatchObject(damagedBy('over_limit'));
});

const uuidBox = (content: string, uuid = '\xd8\xfe\xc3\xd6\x1b\x0e\x48\x3c\x92\x97\x58\x28\x87\x7e\xc4\x81'): string =>
  box('uuid', `${uuid}\0\0\0\0${content}`);
const storeBox = (purpose: string, store: string): string =>
  uuidBox(`${purpose}\0${purpose === 'update' ? '' : integer(0, 8)}${store}\0\0`);
const heic = (...boxes: string[]): Uint8Array<ArrayBuffer> => file(box('ftyp', 'heic\0\0\0\0mif1') + boxes.join(''));
const CAMERA_STORE = storeOf(manifest('active', [actions(CAMERA)]));

test.each([
  ['an original store', heic(storeBox('original', STORE))],
  ['an update store before the manifest one', heic(storeBox('update', STORE), storeBox('manifest', CAMERA_STORE))],
  ['a store beside a Merkle box and a box of another use', heic(uuidBox('merkle\0x'), storeBox('manifest', STORE), uuidBox('x', 'z'.repeat(16)))],
])('%s is read from uuid boxes', async (_store, bytes) => {
  expect(await detect(bytes)).toMatchObject(READ);
});

test.each([
  ['two manifest stores', heic(storeBox('manifest', STORE), storeBox('original', STORE)), 'several_c2pa_stores'],
  ['an empty store beside a sound one', heic(uuidBox(`manifest\0${integer(0, 8)}`), storeBox('manifest', STORE)), 'several_c2pa_stores'],
  ['two update stores', heic(storeBox('update', STORE), storeBox('manifest', STORE), storeBox('update', STORE)), 'several_c2pa_stores'],
  ['a box cut before its store', heic(uuidBox('manifest\0\0\0\0')), 'damaged_c2pa'],
  ['a purpose with no end', heic(uuidBox('manifest')), 'damaged_c2pa'],
  ['a false box length after the store', heic(storeBox('manifest', STORE), box('free', '', 9)), 'damaged_structure'],
])('with %s, a HEIC has a store that cannot be read', async (_problem, bytes, reason) => {
  expect(await detect(bytes)).toMatchObject(damagedBy(reason));
});

test('a store refused beside a sound one is still one of several, so none counts', async () => {
  const none = { status: 'error', signals: [], c2pa: UNREADABLE };
  const cap = 4 * 1024 * 1024;
  const overCap = STORE.padEnd(cap + 1, '\0');
  const cut = (purpose: string): string => uuidBox(`${purpose}\0`.padEnd(purpose.length + 5, '\0'));

  expect(await detect(image(STORE.padEnd(cap, '\0')))).toMatchObject(READ);
  for (const bytes of [
    webp(riffChunk('C2PA', overCap), riffChunk('C2PA', STORE)),
    webp(riffChunk('C2PA', STORE), riffChunk('C2PA', overCap)),
    heic(storeBox('manifest', STORE), storeBox('original', overCap)),
  ]) {
    expect(await detect(bytes)).toMatchObject({ ...none, error_reason: 'over_limit' });
  }
  expect(await detect(heic(cut('manifest'), storeBox('manifest', STORE)))).toMatchObject({ ...none, error_reason: 'damaged_c2pa' });
});

test.each([
  ['a cut manifest box beside an update one', heic(uuidBox('manifest\0\0\0\0'), storeBox('update', STORE))],
  ['a box whose purpose has no end', heic(uuidBox('manifest'), storeBox('manifest', STORE))],
])('%s is damage, but hides no store', async (_box, bytes) => {
  expect(await detect(bytes)).toMatchObject({ ...READ, error: 'partial_read', error_reason: 'damaged_c2pa' });
});

test('a file with only a Merkle box has C2PA that cannot be read, and is no error', async () => {
  expect(await detect(heic(uuidBox('merkle\0x')))).toMatchObject({ status: 'no_marker', c2pa: UNREADABLE, error: null });
});

/* The boxes of a store */

const many = (count: number, item: (index: number) => string): string[] => Array.from({ length: count }, (_, index) => item(index));

test('a store is read up to 128 manifests, and to 1,024 boxes in one box', async () => {
  const active = manifest('active', [actions(GENERATED)]);
  const manifests = (count: number) => image(storeOf(...many(count - 1, (index) => manifest(`m${index}`, [])), active));
  const boxes = (count: number) => image(storeOf(...many(count - 1, () => box('free', '')), active));

  for (const [build, cap] of [[manifests, 128], [boxes, 1024]] as const) {
    expect(await detect(build(cap))).toMatchObject(READ);
    expect(await detect(build(cap + 1))).toMatchObject(damagedBy('over_limit'));
  }
});

test.each([
  ['a type other than C2PA', superbox('c2ma', 'c2pa')],
  ['another label', superbox('c2pa', 'other')],
  ['no superbox', box('free', STORE)],
  ['no description', box('jumb', manifest('active', []))],
  ['a label with no end', box('jumb', box('jumd', `${STORE.slice(16, 33)}c2pa`))],
  ['a box length of 0', storeOf(box('free', '', 0))],
  ['a box shorter than its header', storeOf(box('free', '', 7))],
  ['a 64-bit box length above 2^53', storeOf(`${integer(1, 4)}free${integer(2n ** 53n + 1n, 8)}`)],
  ['bytes left after its last box', box('jumb', `${STORE.slice(8)}xx`)],
])('a store with %s is damage', async (_problem, store) => {
  expect(await detect(image(store))).toMatchObject(damagedBy('damaged_c2pa'));
});

test('a manifest of the type c2md is read', async () => {
  expect(await detect(image(STORE.replace('c2ma', 'c2md')))).toMatchObject(READ);
});

/* CBOR and JSON */

const withValue = (value: string): string => map({ other: value, actions: list(action(GENERATED)) });
const nested = (depth: number, open: string, close: string): string => open.repeat(depth) + close;

test.each([
  ['numbers of every size', list('\x18\xff', '\x19\xff\xff', '\x1a\xff\xff\xff\xff', `\x1b${integer(2n ** 63n - 1n, 8)}`, '\x20', '\x1b\0\0\0\0\0\0\0\x01')],
  ['floats and simple values', list('\xf4', '\xf6', '\xf7', '\xf8\xff', '\xf9\xbc\0', '\xfa\xbf\x80\0\0', '\xfb\xbf\xf0\0\0\0\0\0\0')],
  ['tags and byte strings', '\xd8\x20\x43\xff\0\xff'],
  ['keys that are not text', '\xa2\x01\x02\x41a\xa0'],
  ['nesting up to its cap', nested(15, '\x81', '\0')],
])('CBOR is read past %s', async (_kind, value) => {
  expect(await detectManifest([cborAssertion('c2pa.actions', withValue(value))])).toMatchObject(READ);
});

test.each([
  ['a text longer than the data', '\x7a\xff\xff\xff\xffx', 'damaged_c2pa'],
  ['a text of a 64-bit length', '\x7b\xff\xff\xff\xff\xff\xff\xff\xff', 'damaged_c2pa'],
  ['a map of 4 billion entries', '\xba\xff\xff\xff\xff', 'damaged_c2pa'],
  ['a reserved length', '\x1c'.padEnd(17, '\0'), 'damaged_c2pa'],
  ['an integer of indefinite length', '\x1f', 'damaged_c2pa'],
  ['a tag of indefinite length', '\xdf\0', 'damaged_c2pa'],
  ['a break code in a tag', '\x9f\xc1\xff\xff', 'damaged_c2pa'],
  ['a list of a reserved length', '\x9c\xff', 'damaged_c2pa'],
  ['a text chunk in a byte string', '\x5f\x61a\xff', 'damaged_c2pa'],
  ['a chunk of a reserved length', '\x7f\x7c\xff', 'damaged_c2pa'],
  ['too many chunks', `\x7f${'\x60'.repeat(65_536)}\xff`, 'over_limit'],
  ['nothing', '', 'damaged_c2pa'],
  ['bytes after the item', '\xa0\0', 'damaged_c2pa'],
  ['nesting past its cap', nested(17, '\x81', '\0'), 'over_limit'],
  ['tags nested past their cap', nested(17, '\xc1', '\0'), 'over_limit'],
  ['too many items', head(4, 65_536) + '\0'.repeat(65_536), 'over_limit'],
])('CBOR with %s is damage', async (_problem, cbor, reason) => {
  // Also in an assertion that is information only.
  for (const label of ['c2pa.actions', 'c2pa.ai-disclosure']) {
    expect(await detectManifest([actions(GENERATED), cborAssertion(label, cbor)])).toMatchObject(damagedBy(reason));
  }
  // But not in a soft binding, nor in an assertion that is not used.
  for (const label of ['c2pa.soft-binding', 'c2pa.metadata']) {
    expect(await detectManifest([actions(GENERATED), cborAssertion(label, cbor)])).toMatchObject(READ);
  }
});

test('the first of a repeated CBOR key that is text counts, and the last of a JSON one', async () => {
  const name = 'digitalSourceType';
  const inChunks = `\x7f${text(name.slice(0, 7))}${text(name.slice(7))}\xff`;
  const cbor = `\xa4${head(2, name.length)}${name}${text(CAMERA)}${text(name)}${text(GENERATED)}${text(name)}${text(CAMERA)}${inChunks}${text(CAMERA)}`;
  const json = `{"actions":[{"digitalSourceType":"${CAMERA}","digitalSourceType":"${GENERATED}"}]}`;

  expect(await detectManifest([cborAssertion('c2pa.actions', map({ actions: list(cbor) }))])).toMatchObject(READ);
  expect(await detectManifest([jsonAssertion('c2pa.actions', json)])).toMatchObject(READ);
});

test('JSON is read up to its depth', async () => {
  const json = (depth: number) => jsonAssertion('c2pa.actions', `{"a":${nested(depth - 1, '[', ']'.repeat(depth - 1))},"actions":[{"digitalSourceType":"${GENERATED}"}]}`);

  expect(await detectManifest([json(31)])).toMatchObject(READ);
  expect(await detectManifest([json(32)])).toMatchObject(damagedBy('over_limit'));

  // Brackets in a string do not count, also after an escaped quote.
  const inText = jsonAssertion('c2pa.actions', `{"a":"\\"${'['.repeat(32)}","actions":[{"digitalSourceType":"${GENERATED}"}]}`);
  expect(await detectManifest([inText])).toMatchObject(READ);
});

test.each([
  ['is cut', '{"actions":['],
  ['is not UTF-8', '{"a":"\xff"}'],
  ['has half a character, though the key is repeated', '{"a":"\\ud83d","a":1}'],
  ['starts with a byte order mark', utf8('\ufeff{}')],
  ['nests without end', '['.repeat(50_000), 'over_limit'],
  // The items are counted before anything else is checked.
  ['holds too many items, is cut and is not UTF-8', `\xff[${'0,'.repeat(65_536)}`, 'over_limit'],
])('JSON that %s is damage', async (_problem, json, reason = 'damaged_c2pa') => {
  expect(await detectManifest([jsonAssertion('c2pa.actions', json)])).toMatchObject(damagedBy(reason));
});

/* What the manifests declare */

const scopes = async (...manifests: string[]): Promise<Record<string, string>> => {
  const { signals } = await detect(image(storeOf(...manifests)));
  return Object.fromEntries(signals.map(({ value, scope }) => [value, scope]));
};

test('the relationships along a chain of ingredients combine', async () => {
  const chain = (outer: string, inner: string) =>
    scopes(
      manifest('inner', [actions('inner')]),
      manifest('outer', [ingredient(inner, 'inner'), actions('outer')]),
      manifest('active', [ingredient(outer, 'outer')]),
    );

  expect(await chain('parentOf', 'componentOf')).toEqual({ outer: 'parent_of', inner: 'component_of' });
  expect(await chain('componentOf', 'parentOf')).toEqual({ outer: 'component_of', inner: 'component_of' });
  expect(await chain('componentOf', 'inputTo')).toEqual({ outer: 'component_of', inner: 'ingredient' });
  expect(await chain('inputTo', 'parentOf')).toEqual({ outer: 'ingredient', inner: 'ingredient' });
});

test('a chain is followed for 8 links, and a manifest past them is an ingredient', async () => {
  const chain = many(10, (index) => manifest(`m${index}`, [actions(`v${index}`), ...(index ? [ingredient('parentOf', `m${index - 1}`)] : [])]));

  expect(await scopes(...chain)).toMatchObject({ v9: 'active', v8: 'parent_of', v1: 'parent_of', v0: 'ingredient' });
});

test.each(['c2pa.ingredient', 'c2pa.ingredient.v2', 'c2pa.ingredient.v3'])('a %s points to its activeManifest before its c2pa_manifest', async (label) => {
  const reference = (target: string) => map({ url: text(`self#jumbf=/c2pa/${target}`) });
  const both = map({ relationship: text('parentOf'), c2pa_manifest: reference('old'), activeManifest: reference('new') });
  const manifests = [manifest('old', [actions('old')]), manifest('new', [actions('new')])];

  expect(await scopes(...manifests, manifest('active', [cborAssertion(label, both)]))).toEqual({ new: 'parent_of', old: 'ingredient' });
});

test.each([
  ['a label two manifests share', 'self#jumbf=/c2pa/twin'],
  ['another box', 'self#jumbf=/other/twin'],
  ['the store alone', 'self#jumbf=/c2pa'],
  ['a manifest elsewhere', 'https://example.com/c2pa/only'],
])('a reference to %s points to no manifest', async (_target, url) => {
  const source = cborAssertion('c2pa.ingredient', map({ relationship: text('parentOf'), c2pa_manifest: map({ url: text(url) }) }));
  const twin = manifest('twin', [actions(GENERATED)]);

  const { signals } = await detect(image(storeOf(twin, twin, manifest('only', []), manifest('active', [source]))));

  expect(signals.map(({ scope }) => scope)).toEqual(['ingredient']);
});

test('a manifest that several ingredients reach is read once, with the first relationship', async () => {
  const shared = manifest('shared', [actions(GENERATED)]);
  const between = manifest('between', [ingredient('parentOf', 'shared')]);
  const active = manifest('active', [ingredient('parentOf', 'between'), ingredient('componentOf', 'shared')]);
  const { signals } = await detect(image(storeOf(shared, between, active)));

  expect(signals.map(({ scope }) => scope)).toEqual(['parent_of']);
});

test('an action without a Digital Source Type takes that of the last template for it, else of `*`', async () => {
  const template = (name: string, source: string) => map({ action: text(name), digitalSourceType: text(source) });
  const assertion = map({
    templates: list(template('a', 'first'), template('a', 'last'), template('*', 'any'), map({ action: text('a') })),
    actions: list(map({ action: text('a') }), map({ action: text('b') }), map({ action: text('a'), digitalSourceType: text('own') })),
  });
  const { signals } = await detectManifest([cborAssertion('c2pa.actions__12', assertion)]);

  expect(signals.map(({ value }) => value)).toEqual(['last', 'any', 'own']);
});

test.each([
  ['a v1 string', map({ claim_generator: text(' Old/1.0 '), claim_generator_info: map({ name: text('New') }) }), 'Old/1.0'],
  ['a name and a version', map({ claim_generator: text(' '), claim_generator_info: map({ name: text('New'), version: text('2') }) }), 'New 2'],
  ['the first of a list', map({ claim_generator_info: list(map({ name: text('One') }), map({ name: text('Two') })) }), 'One'],
  ['a name that is not UTF-8', map({ claim_generator: text('Caf\xe9') }), 'Caf?'],
  ['a character split between two chunks', map({ claim_generator: '\x7f\x64Caf\xc3\x61\xa9\xff' }), 'Café'],
  ['a long name', map({ claim_generator: text(utf8(`${'x'.repeat(98)}\u20ac`)) }), 'x'.repeat(98)],
  ['no name', map({ claim_generator_info: map({ version: text('2') }) }), null],
])('the tool is the generator of the first claim: %s', async (_form, cbor, tool) => {
  const claims = claim(cbor) + claim(map({ claim_generator: text('Second') }));

  expect(await detectManifest([actions(CAMERA)], claims)).toMatchObject({ status: 'no_marker', tool, error: null });
});

/** Actions with nothing but a software agent, already encoded. */
const agents = (...values: string[]): string =>
  cborAssertion('c2pa.actions', map({ actions: list(...values.map((value) => map({ softwareAgent: value }))) }));

test.each([
  ['a string', text(' Grok 2\0'), 'Grok 2'],
  ['a name and a version', map({ name: text(' Grok'), version: text('2 ') }), 'Grok 2'],
  ['a name whose version is not text', map({ name: text('Grok'), version: '\x02' }), 'Grok'],
  ['a blank string', text(' \0'), null],
  ['a blank name and a version', map({ name: text(' '), version: text('Grok') }), null],
  ['a list of names', list(map({ name: text('Grok') })), null],
])('the software agent of an action can be %s', async (_form, agent, value) => {
  const signals = value === null ? [] : [{ kind: 'known_generator', value, container: 'c2pa', confidence: 'low', scope: 'active' }];

  expect(await detectManifest([agents(agent)])).toMatchObject({ signals, tool: value, error: null });
});

test('software agents are cut to 1,024 bytes, and those that differ only past them are one', async () => {
  const start = `${'x'.repeat(1019)} Grok`;
  const { signals } = await detectManifest([agents(text(`${start}a`), text(`${start}b`))]);

  expect(signals).toHaveLength(1);
});

test('the claim generator comes before the software agents, and a value they share gives one Signal', async () => {
  const { signals, tool } = await detectManifest([agents(text('Kling'), text('Grok'))], claim(map({ claim_generator: text('Grok') })));

  expect(tool).toBe('Grok');
  expect(signals.map(({ value }) => value)).toEqual(['Grok', 'Kling']);
});

const watermarked = (...names: string[]): string =>
  cborAssertion('c2pa.actions.v2', map({ actions: list(...names.map((name) => map({ action: text(name) }))) }));
const softBindings = (...algorithms: string[]): string[] =>
  algorithms.map((algorithm, index) => cborAssertion(`c2pa.soft-binding__${index}`, map({ alg: text(algorithm) })));

test('the first 64 actions of all the assertions are read for an agent, and every one for a watermark', async () => {
  // An action without an agent counts too, and a blank agent does not hide the next one.
  const none = many(31, () => '\xf6');
  const { signals, tool } = await detectManifest([
    agents(text(' '), ...none),
    agents(...none, text('Grok'), text('Kling')),
    watermarked('c2pa.edited', 'c2pa.watermarked.unbound'),
  ]);

  expect(tool).toBe('Grok');
  expect(signals.map(({ value }) => value)).toEqual(['Grok', '']);
});

const LISTED = 'com.adobe.trustmark.P';
const UNLISTED = `com.example.${'x'.repeat(88)}`;

test.each([
  ['a listed algorithm and an unbound watermark are two', ['c2pa.watermarked.unbound', 'c2pa.edited'], [LISTED], [LISTED, '']],
  ['every listed algorithm is named, and no unlisted one beside it', ['c2pa.watermarked'], [LISTED, 'es.lumatrace', UNLISTED], [LISTED, 'es.lumatrace']],
  ['an unlisted algorithm given twice is one', ['c2pa.watermarked.bound'], [UNLISTED, UNLISTED], [UNLISTED]],
  ['two that differ only past the cut are two', ['c2pa.watermarked.bound'], [`${UNLISTED}1`, `${UNLISTED}2`], ['']],
  ['without a soft binding no algorithm is named', ['c2pa.watermarked.bound', 'c2pa.edited'], [], ['']],
  ['an algorithm with a line break is not shown', ['c2pa.watermarked.bound'], ['a\nb'], ['']],
  ['16 are read, and a fingerprint is no candidate', ['c2pa.watermarked.bound'], [...many(15, () => 'io.iscc.v0'), UNLISTED], [UNLISTED]],
  ['a listed name in another case is not listed', ['c2pa.created'], [LISTED.toUpperCase()], []],
])('declared watermarks: %s', async (_rule, names, algorithms, expected) => {
  const { status, signals } = await detectManifest([watermarked(...names), ...softBindings(...algorithms)]);

  expect(status).toBe('no_marker');
  expect(signals.map(({ value }) => value)).toEqual(expected);
});

const disclosure = (fields: Record<string, string>, label = 'c2pa.ai-disclosure'): string => cborAssertion(label, map(fields));

test('an AI disclosure keeps two fields that are text, and the Scope of what it is about', async () => {
  const parent = manifest('parent', [
    disclosure({ humanOversightLevel: text('b'), modelType: text('a') }),
    disclosure({ modelType: '\0' }),
    // A watermark is read only in the active manifest.
    ...softBindings(LISTED),
  ]);
  const active = manifest('active', [ingredient('parentOf', 'parent'), disclosure({ modelType: text('') }, 'c2pa.ai-disclosure.ingredient')]);

  expect(await scopes(parent, active)).toEqual({
    'modelType: a; humanOversightLevel: b': 'parent_of',
    present: 'parent_of',
    'modelType: ': 'ingredient',
  });
});

test('AI disclosures count towards the 64 Signals of a store, and declared watermarks do not', async () => {
  const disclosures = (count: number) => many(count, (index) => disclosure({ modelType: text(`m${index}`) }));
  // The same value in a Signal of another kind is one more.
  const read = (count: number) => detectManifest([actions('modelType: m0'), ...disclosures(count), ...softBindings(LISTED)]);

  expect((await read(63)).signals).toHaveLength(65);
  expect(await read(64)).toMatchObject(damagedBy('over_limit'));
});

test('a Signal value is cut, and no other text of a manifest is kept', async () => {
  const secret = map({ action: text('SECRET'), description: text('SECRET'), digitalSourceType: text('x'.repeat(300)) });
  const assertions = [
    cborAssertion('c2pa.actions', map({ actions: list(secret) })),
    ingredient('parentOf', 'SECRET'),
    jsonAssertion('SECRET', '"SECRET"'),
    disclosure({ prompt: text('SECRET') }),
    ...softBindings('SECRET with spaces'),
    watermarked('c2pa.watermarked'),
  ];
  const result = await detectManifest(assertions, claim(map({ instanceID: text('SECRET') })));

  expect(result).toMatchObject({ signals: [{ value: 'x'.repeat(255) }, { value: 'present' }, { value: '' }], error: null });
  expect(JSON.stringify(result)).not.toContain('SECRET');
});

/* The outcome of an outside verifier. The corpus covers how it changes the status. */

test('a signature outcome leaves a file without an embedded store, and an error, as they are', async () => {
  const outcome = { signature_state: 'invalid', ingredient_failure: false } as const;
  const none = await detect(webp(riffChunk('XMP ', XMP)));
  const provenance = 'xmlns:dcterms="http://purl.org/dc/terms/" dcterms:provenance="https://cai.example.com/m"';
  const remote = await detect(webp(riffChunk('XMP ', XMP.replace('/></rdf:RDF>', ` ${provenance}/></rdf:RDF>`))));
  const damaged = await detect(image(STORE.slice(0, -1)));

  expect(applySignatureOutcome(none, outcome)).toEqual(none);
  expect(remote.c2pa.presence).toBe('remote_reference');
  expect(applySignatureOutcome(remote, outcome)).toEqual(remote);
  expect(applySignatureOutcome(damaged, outcome)).toEqual({ ...damaged, signature_state: 'invalid' });
});

test('a payload refused for the 8 MiB of one file does not count toward them', async () => {
  const guid = '0123456789ABCDEF0123456789ABCDEF';
  const xmp = (attribute: string): string => XMP.replace(/ext:DigitalSourceType="[^"]*"/, attribute);
  const naming = xmp(`xmlns:note="http://ns.adobe.com/xmp/note/" note:HasExtendedXMP="${guid}"`);
  const extended = segment(0xe1, `http://ns.adobe.com/xmp/extension/\0${guid}${integer(XMP.length, 4)}${integer(0, 4)}${XMP}`);
  // An empty TIFF, padded: 129 of them leave less than 4 KB.
  const exif = segment(0xe1, `Exif\0\0${'MM\0\x2a\0\0\0\x08'.padEnd(65_000, '\0')}`);
  const store = superbox('c2pa', 'c2pa', box('free', ' '.repeat(4000)));

  // The store and the Extended XMP are joined, in this order, once the walk ends.
  const image = jpeg(segment(0xe1, `http://ns.adobe.com/xap/1.0/\0${naming}`), extended, exif.repeat(129), ...app11(store, { size: 4000 }));
  expect(await detect(image)).toMatchObject({
    status: 'edited',
    error: 'partial_read',
    error_reason: 'over_limit',
    c2pa: UNREADABLE,
  });
});
