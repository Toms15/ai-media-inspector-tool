import { expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

/* WebP, AVIF and HEIC bytes the corpus does not cover. Every file is generated here. */

const GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

const file = (...parts: string[]): Uint8Array<ArrayBuffer> => {
  const text = parts.join('');
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index++) bytes[index] = text.charCodeAt(index);
  return bytes;
};

/** An unsigned big-endian integer of `length` bytes, as one character per byte. */
const integer = (value: number | bigint, length: number): string =>
  Array.from({ length }, (_, index) =>
    String.fromCharCode(Number((BigInt(value) >> BigInt(8 * (length - 1 - index))) & 0xffn)),
  ).join('');

const littleEndian = (value: number): string => [...integer(value, 4)].reverse().join('');

const XMP =
  '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ' +
  `xmlns:ext="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" ext:DigitalSourceType="${GENERATED}"/></rdf:RDF>`;

/** Where the Software value starts in a TIFF block built here. */
const VALUE = 26;

/** A TIFF block with only one ASCII value, of more than 4 bytes: Software, or another tag. */
const tiff = (value: string, tag = 0x0131): string =>
  `MM\0\x2a${integer(8, 4)}${integer(1, 2)}${integer(tag, 2)}${integer(2, 2)}${integer(value.length, 4)}${integer(VALUE, 4)}${integer(0, 4)}${value}`;

const TIFF = tiff('GIMP\0');

const CLEAN = { status: 'generated', error: null };
const NOTHING = { status: 'no_marker', signals: [], tool: null, error: null };

/* WebP */

const chunk = (type: string, body: string, length = body.length): string =>
  `${type}${littleEndian(length)}${body}${body.length % 2 ? '\0' : ''}`;

const webp = (chunks: string, riffLength = 4 + chunks.length): string =>
  `RIFF${littleEndian(riffLength)}WEBP${chunks}`;

const IMAGE = chunk('VP8L', 'odd');
const XMP_CHUNK = chunk('XMP ', XMP);

test.each([
  ['with padding after the last chunk', webp(`${IMAGE}${XMP_CHUNK}${chunk('EXIF', TIFF)}${'\0'.repeat(7)}`)],
  ['with other bytes after the RIFF', `${webp(chunk('EXIF', TIFF) + XMP_CHUNK + IMAGE)}${'junk'.repeat(9)}`],
  ['with the header JPEG puts before EXIF', webp(XMP_CHUNK + chunk('EXIF', `Exif\0\0${TIFF}`))],
  ['with as many chunks as are walked', webp(chunk('EXIF', TIFF) + XMP_CHUNK + chunk('JUNK', '').repeat(16382))],
])('a WebP is read %s', async (_form, bytes) => {
  expect(await detect(file(bytes))).toMatchObject({ ...CLEAN, tool: 'GIMP' });
});

test.each([
  ['a chunk past the RIFF, but not past the file', `${webp(XMP_CHUNK + chunk('JUNK', '', 8))}${'\0'.repeat(64)}`, 'damaged_structure'],
  ['a chunk of 4 GB', webp(XMP_CHUNK + chunk('JUNK', '', 0xffffffff)), 'damaged_structure'],
  ['one chunk too many', webp(XMP_CHUNK + chunk('JUNK', '').repeat(16384)), 'over_limit'],
  ['too many payloads', webp(XMP_CHUNK + chunk('EXIF', TIFF).repeat(256)), 'over_limit'],
])('after %s, a WebP is read in part', async (_problem, bytes, reason) => {
  expect(await detect(file(bytes))).toMatchObject({ status: 'generated', error: 'partial_read', error_reason: reason });
});

test.each([
  ['past the file', webp(XMP_CHUNK, 5 + XMP_CHUNK.length)],
  ['too short for its own type', webp(XMP_CHUNK, 3)],
])('a RIFF length %s is damage', async (_problem, bytes) => {
  expect(await detect(file(bytes))).toMatchObject({ status: 'error', signals: [], error_reason: 'damaged_structure' });
});

/* AVIF and HEIC */

const box = (type: string, body: string, length = 8 + body.length): string => `${integer(length, 4)}${type}${body}`;

/** A box with a 64-bit length. */
const largeBox = (type: string, body: string, length: number | bigint = 16 + body.length): string =>
  `${integer(1, 4)}${type}${integer(length, 8)}${body}`;

const VERSION_0 = '\0\0\0\0';
const c2paBox = (content: string): string =>
  box('uuid', `\xd8\xfe\xc3\xd6\x1b\x0e\x48\x3c\x92\x97\x58\x28\x87\x7e\xc4\x81${VERSION_0}${content}`);
const FTYP = box('ftyp', `heic${VERSION_0}mif1`);
const RDF = 'application/rdf+xml';

/** Every item is stored here, so that its offset is known before the boxes that point to it are built. */
const DATA = 8 + FTYP.length;

interface Infe {
  readonly id?: number;
  readonly type?: string;
  readonly contentType?: string;
  readonly version?: number;
}

const infe = ({ id = 1, type = 'mime', contentType = RDF, version = 2 }: Infe = {}): string =>
  box(
    'infe',
    `${integer(version, 1)}\0\0\0${integer(id, version === 2 ? 2 : 4)}\0\0${type}SECRET\0${type === 'mime' ? `${contentType}\0` : ''}`,
  );

const iinf = (...entries: string[]): string => box('iinf', `${VERSION_0}${integer(entries.length, 2)}${entries.join('')}`);

interface Item {
  readonly id?: number;
  readonly method?: number;
  readonly otherFile?: number;
  readonly base?: number | bigint;
  readonly extents: readonly (readonly [offset: number | bigint, length: number | bigint])[];
}

interface Iloc {
  readonly version?: number;
  /** Bytes of an extent's offset, of its length, of the item's base offset and of an extent's index, which is never used. */
  readonly sizes?: readonly [number, number, number, number];
  readonly count?: number;
}

const iloc = (items: Item[], { version = 1, sizes = [4, 4, 0, 0], count = items.length }: Iloc = {}): string => {
  const [offsetSize, lengthSize, baseSize, indexSize] = sizes;
  const idSize = version < 2 ? 2 : 4;
  const list = items.map(({ id = 1, method = 0, otherFile = 0, base = 0, extents }) =>
    [
      integer(id, idSize),
      version > 0 ? integer(method, 2) : '',
      integer(otherFile, 2),
      integer(base, baseSize),
      integer(extents.length, 2),
      ...extents.map(
        ([offset, length]) => '\xff'.repeat(indexSize) + integer(offset, offsetSize) + integer(length, lengthSize),
      ),
    ].join(''),
  );
  const fields = integer(offsetSize * 16 + lengthSize, 1) + integer(baseSize * 16 + indexSize, 1);
  return box('iloc', `${integer(version, 1)}\0\0\0${fields}${integer(count, idSize)}${list.join('')}`);
};

const heic = (data: string, ...metaBoxes: string[]): string =>
  FTYP + box('mdat', data) + box('meta', VERSION_0 + metaBoxes.join(''));

const WHOLE = [[DATA, XMP.length]] as const;
const LISTED = iinf(infe());

test.each([
  ['the major brand', box('ftyp', `avif${VERSION_0}`)],
  ['a compatible brand past byte 12', box('ftyp', `isom${VERSION_0}iso8miafheic`)],
  ['the last brand of the longest box read', box('ftyp', `isom${VERSION_0}${'iso8'.repeat(251)}avis`)],
])('AVIF and HEIC are told from %s', async (_place, ftyp) => {
  expect(await detect(file(ftyp))).toMatchObject(NOTHING);
});

test.each([
  ['only other brands', box('ftyp', `isom${VERSION_0}mp42`)],
  ['a brand in place of the version', box('ftyp', 'isomavifmp42')],
  ['a box longer than the longest read', box('ftyp', `avif${VERSION_0}${'iso8'.repeat(253)}`)],
  ['a box longer than the file', box('ftyp', `avif${VERSION_0}`, 20)],
  ['a box too short for a brand', box('ftyp', `avif${VERSION_0}`, 12)],
  ['a cut header', 'RIFF\0\0\0\0WEB'],
])('a file with %s is unsupported', async (_problem, bytes) => {
  expect(await detect(file(bytes))).toMatchObject({ status: 'unsupported', error: null });
});

test.each([
  ['iloc version 0', LISTED + iloc([{ extents: WHOLE }], { version: 0 })],
  ['iloc version 2 and a 32-bit item ID', iinf(infe({ id: 70000, version: 3 })) + iloc([{ id: 70000, extents: WHOLE }], { version: 2 })],
  ['64-bit fields', LISTED + iloc([{ extents: WHOLE }], { sizes: [8, 8, 8, 8] })],
  ['a base offset and no other', LISTED + iloc([{ base: DATA, extents: [[0, XMP.length]] }], { sizes: [0, 4, 4, 0] })],
  ['several extents', LISTED + iloc([{ base: DATA, extents: [[0, 9], [9, XMP.length - 9]] }], { sizes: [4, 4, 8, 4] })],
  ['iinf version 1', box('iinf', `\x01\0\0\0${integer(1, 4)}${infe()}`) + iloc([{ extents: WHOLE }])],
  ['iloc before iinf', iloc([{ extents: WHOLE }]) + LISTED],
  ['another case of the content type', iinf(infe({ contentType: ' Application/RDF+XML\t' })) + iloc([{ extents: WHOLE }])],
  ['a second box of a type, which does not count', LISTED + iloc([{ extents: WHOLE }]) + iinf()],
  ['a 64-bit box length', largeBox('iinf', LISTED.slice(8)) + iloc([{ extents: WHOLE }])],
  ['a box up to the end of its parent', LISTED + box('iloc', iloc([{ extents: WHOLE }]).slice(8), 0)],
  [
    'an unused item with an offset above 2^53',
    LISTED + iloc([{ id: 2, extents: [[2n ** 62n, 2n ** 62n]] }, { extents: WHOLE }], { sizes: [8, 8, 0, 0] }),
  ],
  [
    'an unused item at the largest offset there can be',
    LISTED + iloc([{ id: 2, base: 2n ** 63n - 1n, extents: [[0, 1]] }, { extents: WHOLE }], { sizes: [8, 8, 8, 0] }),
  ],
])('an XMP item is read with %s', async (_form, metaBoxes) => {
  const result = await detect(file(heic(XMP, metaBoxes)));

  expect(result).toMatchObject(CLEAN);
  expect(JSON.stringify(result)).not.toContain('SECRET');
});

test.each([
  ['right at its start', integer(0, 4)],
  ['after the header JPEG puts before it', `${integer(6, 4)}Exif\0\0`],
])('an EXIF item is read with its TIFF block %s', async (_place, prefix) => {
  const data = prefix + TIFF;
  const boxes = iinf(infe({ type: 'Exif' })) + iloc([{ extents: [[DATA, data.length]] }]);

  expect(await detect(file(heic(data, boxes)))).toMatchObject({ ...NOTHING, tool: 'GIMP' });
});

test.each([
  ['stored in another file', LISTED + iloc([{ otherFile: 1, extents: WHOLE }])],
  ['built by construction method 2', LISTED + iloc([{ method: 2, extents: WHOLE }])],
  ['with an extent of unknown length', LISTED + iloc([{ extents: [...WHOLE, [DATA, 0]] }])],
  ['with no extents', LISTED + iloc([{ extents: [] }])],
  ['with fields that take no bytes', LISTED + iloc([{ extents: WHOLE }], { sizes: [0, 0, 0, 0] })],
  ['after one whose extents have only an index', LISTED + iloc([{ id: 2, extents: WHOLE }, { extents: WHOLE }], { sizes: [0, 0, 0, 8] })],
  ['of another content type', iinf(infe({ contentType: 'text/plain' })) + iloc([{ extents: WHOLE }])],
  ['with no location', LISTED],
])('an item %s is skipped', async (_kind, metaBoxes) => {
  expect(await detect(file(heic(XMP, metaBoxes)))).toMatchObject(NOTHING);
});

test.each([
  ['an offset past the file', LISTED + iloc([{ extents: [[0xffffffff, 1]] }]), 'damaged_structure'],
  ['a length past the file', LISTED + iloc([{ extents: [[DATA, 1e6]] }]), 'damaged_structure'],
  ['an offset above 2^53', LISTED + iloc([{ extents: [[2n ** 53n + 1n, 1]] }], { sizes: [8, 4, 0, 0] }), 'damaged_structure'],
  [
    'a length of 64 bits, even in an unused item',
    LISTED + iloc([{ id: 2, extents: [[0, 2n ** 64n - 1n]] }], { sizes: [4, 8, 0, 0] }),
    'damaged_structure',
  ],
  [
    'a sum of base and offset over 63 bits, even in an unused item',
    LISTED + iloc([{ id: 2, base: 2n ** 63n - 1n, extents: [[1, 1], [0, 1]] }], { sizes: [8, 4, 8, 0] }),
    'damaged_structure',
  ],
  ['an unknown iloc version', LISTED + iloc([{ extents: WHOLE }], { version: 3 }), 'damaged_structure'],
  ['a range outside idat', LISTED + iloc([{ method: 1, extents: WHOLE }]) + box('idat', 'x'), 'damaged_structure'],
  ['a field of 3 bytes', LISTED + iloc([{ extents: [[1, 1]] }], { sizes: [3, 4, 0, 0] }), 'damaged_structure'],
  ['fewer locations than counted', LISTED + iloc([{ extents: WHOLE }], { count: 2 }), 'damaged_structure'],
  ['too many locations', LISTED + iloc([], { version: 2, count: 0xffffffff }), 'over_limit'],
  ['too many extents', LISTED + iloc([{ extents: Array.from({ length: 65 }, () => [DATA, 1] as const) }]), 'over_limit'],
  ['overlapping extents over the cap', LISTED + iloc([{ extents: [[0, 1], [0, 4 * 1024 * 1024]] }]), 'over_limit'],
  ['too many item entries', iinf(infe({ type: 'hvc1' }).repeat(4097)) + iloc([]), 'over_limit'],
  ['too many boxes inside meta', box('free', '').repeat(1025), 'over_limit'],
  ['a box past its parent', LISTED + box('iloc', '', 9), 'damaged_structure'],
  ['a box shorter than its header', box('free', '', 7), 'damaged_structure'],
  ['a 64-bit box length above 2^53', largeBox('free', '', 2n ** 53n + 1n), 'damaged_structure'],
  ['a 64-bit box length shorter than its header', largeBox('free', '', 15), 'damaged_structure'],
  ['a content type with no end', box('iinf', `${VERSION_0}\0\x01${box('infe', '\x02\0\0\0\0\x01\0\0mimeSECRET')}`) + iloc([]), 'damaged_structure'],
  ['an EXIF item that skips past its end', iinf(infe({ type: 'Exif' })) + iloc([{ extents: [[DATA, 8]] }]), 'damaged_structure'],
])('%s is damage, and hides no intact item', async (_problem, metaBoxes, reason) => {
  // The damage is in a second `meta` box, after a whole one.
  const intact = heic(XMP, LISTED, iloc([{ extents: WHOLE }]));
  const damaged = await detect(file(intact + box('meta', VERSION_0 + metaBoxes)));

  expect(damaged).toMatchObject({ status: 'generated', error: 'partial_read', error_reason: reason });
  expect(JSON.stringify(damaged)).not.toContain('SECRET');
  expect(await detect(file(heic(XMP, metaBoxes)))).toMatchObject({ status: 'error', signals: [], error_reason: reason });
});

/** A `meta` box with an XMP item in its own `idat`, its content padded to `length` bytes. */
const metaWithXmp = (length = 0): string => {
  const boxes = (at: number): string => LISTED + box('idat', XMP) + iloc([{ method: 1, extents: [[at, XMP.length]] }]);
  const content = VERSION_0 + boxes(0);
  return box('meta', length > content.length ? content + box('free', '\0'.repeat(length - content.length - 8)) : content);
};

const META_CAP = 4 * 1024 * 1024;

test('a meta box is read up to its cap, and one over it spoils only itself', async () => {
  const read = (...boxes: string[]) => detect(Buffer.from(FTYP + boxes.join(''), 'latin1'));

  expect(await read(metaWithXmp(META_CAP - 8))).toMatchObject(CLEAN);
  expect(await read(metaWithXmp(META_CAP - 7))).toMatchObject({ status: 'error', signals: [], error_reason: 'over_limit' });
  expect(await read(metaWithXmp(META_CAP - 7), metaWithXmp())).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: 'over_limit',
  });
});

test.each([
  ['a false offset', iloc([{ base: 2n ** 63n - 1n, extents: [[1, 1]] }, { id: 2, extents: WHOLE }], { sizes: [8, 4, 8, 0] }), 'damaged_structure'],
  ['more than an item may hold', iloc([{ extents: [[0, 1], [0, 4 * 1024 * 1024]] }, { id: 2, extents: WHOLE }]), 'over_limit'],
  ['a TIFF block past its end', iloc([{ extents: [[DATA, 8]] }, { id: 2, extents: WHOLE }]), 'damaged_structure'],
  ['fewer than 4 bytes', iloc([{ extents: [[DATA, 3]] }, { id: 2, extents: WHOLE }]), 'damaged_structure'],
])('an EXIF item with %s spoils only itself', async (_problem, locations, reason) => {
  const boxes = iinf(infe({ type: 'Exif' }), infe({ id: 2 })) + locations;

  expect(await detect(file(heic(XMP, boxes)))).toMatchObject({ status: 'generated', error: 'partial_read', error_reason: reason });
});

test('an EXIF item is read when its extents split the length before its TIFF block', async () => {
  const data = `${integer(6, 4)}Exif\0\0${TIFF}`;
  const ends = [1, 3, 9, 12, data.length];
  const extents = ends.map((end, index) => [DATA + (ends[index - 1] ?? 0), end - (ends[index - 1] ?? 0)] as const);

  expect(await detect(file(heic(data, iinf(infe({ type: 'Exif' })), iloc([{ extents }]))))).toMatchObject({ ...NOTHING, tool: 'GIMP' });
});

test('an EXIF item is read up to its cap, and its TIFF block may start at its end but not past it', async () => {
  const most = 4 * 1024 * 1024;
  const read = (data: string) =>
    detect(Buffer.from(heic(data, iinf(infe({ type: 'Exif' })), iloc([{ extents: [[DATA, data.length]] }])), 'latin1'));

  expect(await read((integer(0, 4) + TIFF).padEnd(most, '\0'))).toMatchObject({ ...NOTHING, tool: 'GIMP' });
  expect(await read((integer(0, 4) + TIFF).padEnd(most + 1, '\0'))).toMatchObject({ error_reason: 'over_limit', tool: null });
  // An empty block is damaged EXIF.
  expect(await read(integer(0, 4))).toMatchObject({ error_reason: 'damaged_exif' });
  expect(await read(integer(1, 4))).toMatchObject({ error_reason: 'damaged_structure' });
});

/** A WebP with EXIF chunks of these lengths, then an XMP one. */
const webpWithExif = (lengths: readonly number[]): Buffer => {
  const exif = lengths.map((length) => {
    const bytes = Buffer.alloc(8 + length + (length % 2));
    bytes.write(chunk('EXIF', '', length) + TIFF, 'latin1');
    return bytes;
  });
  const chunks = Buffer.concat([...exif, Buffer.from(XMP_CHUNK, 'latin1')]);
  return Buffer.concat([file(webp('', 4 + chunks.length)), chunks]);
};

test('8 MiB of payloads are kept from a file, and one more byte is damage', async () => {
  const half = 4 * 1024 * 1024;

  expect(await detect(webpWithExif([half, half - XMP.length]))).toMatchObject(CLEAN);
  expect(await detect(webpWithExif([half, half - XMP.length + 1]))).toMatchObject({
    status: 'error',
    signals: [],
    error_reason: 'over_limit',
  });
});

test('a payload over the caps is refused before it is read, and uses up nothing', async () => {
  // The third does not fit the 8 MiB kept, but the XMP still does. Had it been read, too few of the 12 MiB would be left.
  const most = 4 * 1024 * 1024;
  const lengths = [most, most - XMP.length - (XMP.length % 2), most];
  const partial = { status: 'generated', error: 'partial_read', error_reason: 'over_limit' };

  expect(await detect(webpWithExif(lengths))).toMatchObject(partial);

  // Here they all share the same bytes. The third is a little shorter, or it would not fit the 12 MiB beside the boxes.
  const start = DATA + XMP.length;
  const boxes = (last: number): string =>
    iinf(...[2, 3, 4].map((id) => infe({ id, type: 'Exif' })), infe()) +
    iloc([...[...lengths.slice(0, 2), last].map((length, index) => ({ id: index + 2, extents: [[start, length]] as const })), { extents: WHOLE }]);
  const data = XMP + (integer(0, 4) + TIFF).padEnd(most, '\0');
  expect(await detect(Buffer.from(heic(data, boxes(most - boxes(0).length)), 'latin1'))).toMatchObject(partial);
});

/** The locations of items other than the first two, with `count` extents in all, at most 64 each. They take no bytes. */
const extentsOf = (count: number, sizes: Iloc['sizes'] = [0, 0, 0, 0]): string =>
  iloc(
    Array.from({ length: Math.ceil(count / 64) }, (_, index) => ({
      id: index + 3,
      extents: Array.from({ length: Math.min(64, count - index * 64) }, () => [0, 0] as const),
    })),
    { sizes },
  );

/** A `meta` box with an XMP item to find, so that its locations are walked. */
const located = (locations: string): string => box('meta', VERSION_0 + LISTED + locations);
const FIRST = heic(XMP, LISTED, iloc([{ extents: WHOLE }]));
const ONE_MORE = located(iloc([{ extents: WHOLE }]));

// The corpus cases at the caps of a file also wait for the known generators (#24). Once they pass, what is
// asserted here and below about exactly as many as a cap allows only repeats them.
test('16384 extents are walked in a file, and past them later meta boxes with extents are damage', async () => {
  const most = heic(XMP) + located(extentsOf(16383));
  // An item with too many extents is skipped, and they are not counted.
  const skipped = located(iloc([{ id: 3, extents: Array.from({ length: 65 }, () => [0, 0] as const) }], { sizes: [0, 0, 0, 0] }));

  expect(await detect(file(most + ONE_MORE))).toMatchObject(CLEAN);
  // Without an EXIF or XMP item to find, the locations are not walked.
  const unwanted = box('meta', VERSION_0 + iinf(infe({ type: 'hvc1' })) + extentsOf(16384));
  expect(await detect(file(FTYP + box('mdat', XMP) + unwanted + ONE_MORE))).toMatchObject(CLEAN);
  expect(await detect(file(heic(XMP) + skipped + located(extentsOf(16383)) + ONE_MORE))).toMatchObject({ status: 'generated', error: 'partial_read' });
  expect(await detect(file(`${most}${located(extentsOf(1))}${ONE_MORE}`))).toMatchObject({ status: 'error', signals: [], error_reason: 'over_limit' });
});

/** `meta` boxes with `count` empty child boxes in all. */
const childrenOf = (count: number): string =>
  Array.from({ length: Math.ceil(count / 1024) }, (_, index) =>
    box('meta', VERSION_0 + box('free', '').repeat(Math.min(1024, count - index * 1024))),
  ).join('');

/** `meta` boxes with `count` item entries in all, half in `iinf` and half in `iloc`, and nothing to read. */
const entriesOf = (count: number): string =>
  Array.from({ length: Math.ceil(count / 8192) }, (_, index) => {
    const half = Math.min(8192, count - index * 8192) / 2;
    // One item has too many extents: it is skipped, but it counts.
    const items = Array.from({ length: half }, (_item, id) => ({ id: id + 3, extents: Array(id ? 0 : 65).fill([0, 0]) }));
    return box('meta', VERSION_0 + iinf(infe(), ...Array(half - 1).fill(box('free', '\0'))) + iloc(items, { sizes: [0, 0, 0, 0] }));
  }).join('');

test('4096 child boxes of meta are walked in a file, and past them later meta boxes are damage', async () => {
  // The last `meta` box has 2 child boxes.
  expect(await detect(file(FTYP + box('mdat', XMP) + childrenOf(4094) + ONE_MORE))).toMatchObject(CLEAN);
  // Of a box with too many, the one past its own cap is not counted.
  const tooMany = box('meta', VERSION_0 + box('free', '').repeat(1025));
  expect(await detect(file(FTYP + box('mdat', XMP) + tooMany + childrenOf(3070) + ONE_MORE))).toMatchObject({ status: 'generated' });
  for (const count of [4095, 4097]) {
    expect(await detect(file(FTYP + box('mdat', XMP) + childrenOf(count) + ONE_MORE + ONE_MORE))).toMatchObject({
      status: 'error',
      signals: [],
      error_reason: 'over_limit',
    });
  }
});

test('16384 item entries are walked in a file, those of iinf and of iloc in one count', async () => {
  // The last `meta` box has 2 entries.
  const most = FTYP + box('mdat', XMP) + entriesOf(16382);
  const unlocated = box('meta', VERSION_0 + iinf(box('free', '\0')));

  expect(await detect(file(most + ONE_MORE))).toMatchObject({ status: 'generated', error: 'partial_read' });
  // Without an `iloc` beside it an `iinf` is not walked.
  expect(await detect(file(most + unlocated + ONE_MORE))).toMatchObject({ status: 'generated', error: 'partial_read' });
  expect(await detect(file(most + located(iloc([])) + ONE_MORE))).toMatchObject({ status: 'error', signals: [] });
});

test('past the caps of a file, the walk goes on: earlier items stand, and a later C2PA box is found', async () => {
  for (const over of [childrenOf(4095), entriesOf(16384), located(extentsOf(16385))]) {
    expect(await detect(file(`${FIRST}${over}${c2paBox('merkle\0')}`))).toMatchObject({
      status: 'generated',
      error: 'partial_read',
      error_reason: 'over_limit',
      c2pa: { presence: 'embedded' },
    });
  }
});

// The corpus compares only the error kind, not which damage is reported.
test('of several damages in a WebP or a HEIC, the first one met is reported', async () => {
  const reasonOf = async (bytes: string) => (await detect(file(bytes))).error_reason;
  const tooMany = chunk('EXIF', TIFF).repeat(257);
  expect(await reasonOf(webp(tooMany + chunk('JUNK', '', 9)))).toBe('over_limit');

  const cutStore = c2paBox('manifest\0');
  const listed = iinf(infe(), infe({ id: 2 }));
  const falseItem = { extents: [[0xffffffff, 1]] } as const;
  const splitItem = { id: 2, extents: Array.from({ length: 65 }, () => [DATA, 1] as const) };
  const falseBox = box('free', '', 7);

  expect(await reasonOf(heic('', listed, iloc([falseItem])) + cutStore + falseBox)).toBe('damaged_structure');
  expect(await reasonOf(heic('') + cutStore + falseBox)).toBe('damaged_c2pa');
  expect(await reasonOf(heic('', listed, iloc([splitItem])) + cutStore)).toBe('over_limit');
  // A child box is counted before its length is checked.
  expect(await reasonOf(FTYP + childrenOf(4096) + box('meta', VERSION_0 + falseBox))).toBe('over_limit');
  // The whole `iloc` is walked before any item is read.
  expect(await reasonOf(heic('', listed, iloc([falseItem, splitItem])))).toBe('over_limit');
});

test.each([
  ['a box shorter than its header', box('free', '', 7)],
  ['a 64-bit box length of 0', largeBox('free', '', 0)],
  ['a box past the end', box('mdat', '', 9)],
  ['a 64-bit box length with no room for it', `${integer(1, 4)}free`],
])('at the top of a file, %s is damage', async (_problem, last) => {
  const image = heic(XMP, LISTED, iloc([{ extents: WHOLE }]));

  expect(await detect(file(image + last))).toMatchObject({
    status: 'generated',
    error: 'partial_read',
    error_reason: 'damaged_structure',
  });
});

test.each([
  ['Make', 0x010f],
  ['ImageDescription', 0x010e],
  ['DocumentName', 0x010d],
])('generation parameters are read from %s in the EXIF of a HEIC', async (field, tag) => {
  const exif = integer(0, 4) + tiff('workflow:{"nodes":[]}\0', tag);
  const image = heic(exif, iinf(infe({ type: 'Exif' })), iloc([{ extents: [[DATA, exif.length]] }]));

  expect(await detect(file(image))).toMatchObject({
    ...CLEAN,
    signals: [{ kind: 'generation_parameters', value: field, container: 'exif' }],
  });
});

/** A TIFF block with only a UserComment, of more than 4 bytes. */
const commentTiff = (value: string): string =>
  `MM\0\x2a${integer(8, 4)}${integer(1, 2)}${integer(0x8769, 2)}${integer(4, 2)}${integer(1, 4)}${integer(26, 4)}${integer(0, 4)}` +
  `${integer(1, 2)}${integer(0x9286, 2)}${integer(7, 2)}${integer(value.length, 4)}${integer(44, 4)}${integer(0, 4)}${value}`;

/** Here and not beside the other EXIF tests, since a JPEG segment cannot hold a value over the cap. */
const pastCap = (start: string, end = ''): string => start + 'x'.repeat(64 * 1024) + end;
const CODE = 'ASCII\0\0\0';

test.each([
  ['a UserComment with its keys before the cap', commentTiff(pastCap(`${CODE}{"steps":28,"seed":1,"p":"`)), ['UserComment']],
  ['a UserComment with its seed past the cap', commentTiff(pastCap(`${CODE}{"steps":28,"p":"`, '","seed":1}')), []],
  ['a UserComment with its infotext line past the cap', commentTiff(pastCap(CODE, '\nSteps: 20, Seed: 1')), []],
  ['a ComfyUI prompt with no node before the cap', tiff(pastCap('prompt:{"1":{"p":"', '","class_type":"a"}}'), 0x0110), []],
  ['a ComfyUI workflow', tiff(pastCap('workflow:{"class_type":"', '"}'), 0x0110), []],
])('of %s, longer than the cap, only the start counts', async (_form, exif, fields) => {
  const { signals, error } = await detect(file(webp(chunk('EXIF', exif))));

  expect(signals.map(({ value }) => value)).toEqual(fields);
  expect(error).toBeNull();
});

// The directory of this block is at 0x80, a byte that is replaced where it is read as text.
const inner = `${integer(0, 4)}MM\0\x2a${integer(0x80, 4)}${'z'.repeat(0x78)}\0\0`;
const outer = integer(0, 4) + tiff(inner);

test.each([
  ['a Software that is not UTF-8', webp(chunk('EXIF', tiff('Caf\xe9 1\0')))],
  [
    'a Software that covers another EXIF item',
    heic(
      outer,
      iinf(infe({ type: 'Exif' }), infe({ id: 2, type: 'Exif' })),
      iloc([{ extents: [[DATA, outer.length]] }, { id: 2, extents: [[DATA + 4 + VALUE, inner.length]] }]),
    ),
  ],
])('a Buffer with %s is left as it was, and read as any other bytes', async (_value, bytes) => {
  const buffer = Buffer.from(bytes, 'latin1');
  const result = await detect(buffer);

  expect(result).toMatchObject({ status: 'no_marker', error: null });
  expect(result).toEqual(await detect(file(bytes)));
  expect(buffer.equals(file(bytes))).toBe(true);
});

test('only the metadata of an image is read', async () => {
  const image = new Uint8Array(8 * 1024 * 1024);
  const boxes = LISTED + iloc([{ extents: WHOLE }]);
  const files = [
    new Blob([file(`RIFF${littleEndian(4 + 8 + image.length + XMP_CHUNK.length)}WEBPVP8L${littleEndian(image.length)}`), image, file(XMP_CHUNK)]),
    new Blob([file(FTYP + box('mdat', XMP) + box('mdat', '', 8 + image.length)), image, file(box('meta', VERSION_0 + boxes))]),
  ];

  for (const blob of files) {
    let read = 0;
    const slice = blob.slice.bind(blob);
    blob.slice = (start = 0, end = blob.size) => {
      read += end - start;
      return slice(start, end);
    };
    expect(await detect(blob)).toMatchObject(CLEAN);
    expect(read).toBeLessThan(32 * 1024);
  }
});
