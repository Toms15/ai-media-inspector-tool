import type { Dimensions } from '../domain/dimensions.ts';
import { trimAscii } from '../domain/text.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage, FirstDamage } from './damage.ts';
import { MAX_STORE_LENGTH } from './jumbf.ts';
import type { MetadataPayloads } from './payloads.ts';
import { MAX_XMP_LENGTH } from './xmp.ts';

/** Most boxes walked at the top of the file, and as many inside `meta`. */
const MAX_BOXES = 1024;

/** Most child boxes walked in one file, over all its `meta` boxes. */
const MAX_FILE_CHILDREN = 4096;

/** Largest `meta` box read, header included. */
const MAX_META_LENGTH = 4 * 1024 * 1024;

/** Most items listed in `iinf` or `iloc`. */
const MAX_ITEMS = 4096;

/** Most item entries walked in one file: the child boxes of every `iinf` and the items of every `iloc`. */
const MAX_FILE_ITEMS = 16384;

/** Most extents of one item. */
const MAX_EXTENTS = 64;

/** Most extents walked in one file. With fields of size 0 an extent takes no bytes, so the bytes read do not bound them. */
const MAX_FILE_EXTENTS = 16384;

/** Longest item read, whether EXIF or XMP. */
const MAX_ITEM_LENGTH = MAX_XMP_LENGTH;

/** Longest `ftyp` box read. Real ones hold a handful of brands. */
const MAX_FTYP_LENGTH = 1024;

/** A box's size and type, 4 bytes each. */
const BOX_HEADER_LENGTH = 8;

/** The same with a 64-bit size after the type. */
const LARGE_BOX_HEADER_LENGTH = 16;

/** Version and flags, at the start of the boxes that have them. */
const VERSION_LENGTH = 4;

/** Largest file offset there can be, as the plugin has it. */
const MAX_OFFSET = 2n ** 63n - 1n;

/** The brands of AVIF, then those of HEIC and other HEIF images. */
const BRANDS: ReadonlySet<string> = new Set(
  'avif avis heic heix heim heis hevc hevx hevm hevs heif mif1 msf1'.split(' '),
);

const XMP_CONTENT_TYPE = 'application/rdf+xml';

/** The extended type of the `uuid` box that holds a C2PA manifest store. */
const C2PA_UUID = latin1Bytes('\xd8\xfe\xc3\xd6\x1b\x0e\x48\x3c\x92\x97\x58\x28\x87\x7e\xc4\x81');

/** Bytes read to identify a `uuid` box: its extended type, version and flags, and a purpose of up to 63 bytes with its NUL. */
const UUID_PROBE = 84;

/** The offset of the first Merkle box, between the purpose and the store. It is not followed. */
const MERKLE_OFFSET_LENGTH = 8;

interface Box {
  readonly type: string;
  /** Whole length, header included. Never less than the header's. */
  readonly length: number;
  readonly headerLength: number;
}

/** A C2PA manifest store, located but not read yet. */
interface ManifestStore {
  readonly isUpdate: boolean;
  readonly start: number;
  /** Null when its box is truncated. It still counts as one of the file's stores. */
  readonly length: number | null;
}

type ItemKind = 'exif' | 'xmp';

/** A part of an item, in the file or in `idat`. */
interface Extent {
  readonly offset: number;
  readonly length: number;
}

interface ItemLocation {
  readonly isInIdat: boolean;
  readonly extents: readonly Extent[];
}

/** What is counted and noted over the walk of one file. A count past its cap stays there: later boxes are damage too. */
interface Walk {
  children: number;
  items: number;
  extents: number;
  readonly damage: FirstDamage;
}

/**
 * The length of the `ftyp` box a file starts with, from the file's first 12
 * bytes; null when there is none, or none worth reading.
 */
export function ftypLength(head: Uint8Array, fileSize: number): number | null {
  if (head.length < 12) return null;
  const bytes = checked(head);
  const length = bytes.u32(0);
  const isRead = bytes.text(4, 4) === 'ftyp' && length >= 16 && length <= MAX_FTYP_LENGTH && length <= fileSize;
  return isRead ? length : null;
}

/** Whether a whole `ftyp` box names an AVIF or HEIF brand: the major one, or a compatible one after its version. */
export function isAvifOrHeif(ftyp: Uint8Array): boolean {
  if (ftypLength(ftyp, ftyp.length) === null) return false;
  const bytes = checked(ftyp);
  if (BRANDS.has(bytes.text(8, 4))) return true;
  for (let offset = 16; offset + 4 <= ftyp.length; offset += 4) {
    if (BRANDS.has(bytes.text(offset, 4))) return true;
  }
  return false;
}

/**
 * Lifts the metadata out of an AVIF or HEIF file: the EXIF and XMP items its
 * `meta` boxes list, and its C2PA manifest store. A damaged `meta` box, item or
 * C2PA box spoils only itself, and only a false box length or too many boxes
 * stop the walk; the first damage met is thrown once everything else has been
 * read (plugin ADR 0008).
 */
export async function readIsobmff(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const walk: Walk = { children: 0, items: 0, extents: 0, damage: new FirstDamage() };
  try {
    const stores = await walkBoxes(file, payloads, walk);
    // Not after a walk that stopped: an `update` box may lie past that point.
    await readStores(file, stores, payloads);
  } catch (error) {
    walk.damage.note(error);
  }
  walk.damage.throwIfAny();
}

/**
 * The dimensions in the `ispe` properties, found by walking the boxes to them:
 * `meta`, `iprp`, `ipco`. A file has one for each kind of picture in it, such
 * as the tiles, the whole and a preview, and the largest is given, since what
 * is asked is how much a decoder may have to hold. None is given for a file
 * with a `moov` box: it is a sequence, whose frames have their size elsewhere.
 */
export async function readIsobmffDimensions(file: BoundedReader): Promise<Dimensions | null> {
  let largest: Dimensions | null = null;
  let children = 0;
  const count = () => {
    if (++children > MAX_FILE_CHILDREN) throw new Damage('over_limit');
  };

  let offset = 0;
  for (let boxes = 0; offset + BOX_HEADER_LENGTH <= file.size; boxes++) {
    if (boxes === MAX_BOXES) throw new Damage('over_limit');
    const available = file.size - offset;
    const header = checked(await file.read(offset, Math.min(LARGE_BOX_HEADER_LENGTH, available)));
    const box = readBoxHeader(header, 0, available);
    if (box.type === 'moov') return null;
    if (box.type === 'meta') {
      if (box.length > MAX_META_LENGTH) throw new Damage('over_limit');
      const meta = checked(await file.read(offset + box.headerLength, box.length - box.headerLength));
      for (const iprp of childBoxes(meta, VERSION_LENGTH, MAX_BOXES, count)) {
        if (iprp.type !== 'iprp') continue;
        for (const ipco of childBoxes(checked(iprp.content), 0, MAX_BOXES, count)) {
          if (ipco.type !== 'ipco') continue;
          for (const { type, content } of childBoxes(checked(ipco.content), 0, MAX_FILE_CHILDREN, count)) {
            if (type !== 'ispe') continue;
            const ispe = checked(content);
            const [width, height] = [ispe.u32(VERSION_LENGTH), ispe.u32(VERSION_LENGTH + 4)];
            if (!largest || width * height > largest.width * largest.height) largest = { width, height };
          }
        }
      }
    }
    offset += box.length;
  }
  return largest;
}

/** Walks the boxes at the top of the file, reads its `meta` boxes and gives back where its C2PA manifest stores are. */
async function walkBoxes(file: BoundedReader, payloads: MetadataPayloads, walk: Walk): Promise<ManifestStore[]> {
  let offset = 0;
  const stores: ManifestStore[] = [];

  // Fewer bytes left than a box header are padding.
  for (let boxes = 0; offset + BOX_HEADER_LENGTH <= file.size; boxes++) {
    if (boxes === MAX_BOXES) throw new Damage('over_limit');

    const available = file.size - offset;
    const header = checked(await file.read(offset, Math.min(LARGE_BOX_HEADER_LENGTH, available)));
    const box = readBoxHeader(header, 0, available);

    try {
      if (box.type === 'meta') {
        if (box.length > MAX_META_LENGTH) throw new Damage('over_limit');
        const content = await file.read(offset + box.headerLength, box.length - box.headerLength);
        await readItems(file, checked(content), payloads, walk);
      } else if (box.type === 'uuid') {
        const store = await locateStore(file, offset + box.headerLength, box.length - box.headerLength, payloads);
        if (store) stores.push(store);
        if (store?.length === null) throw new Damage('damaged_c2pa');
      }
    } catch (error) {
      walk.damage.note(error);
    }

    offset += box.length;
  }
  return stores;
}

/**
 * Reads the manifest stores that count. An `update` box holds the active
 * manifest, so with one no other store does. When one of them cannot be read
 * none is kept: it is still one of several (plugin ADR 0009).
 */
async function readStores(
  file: BoundedReader,
  stores: readonly ManifestStore[],
  payloads: MetadataPayloads,
): Promise<void> {
  const updates = stores.filter(({ isUpdate }) => isUpdate);
  const counted = updates.length > 0 ? updates : stores;
  if (counted.some(({ length }) => length === null)) return; // The walk noted the damage.

  try {
    for (const { start, length } of counted) {
      if (length === null) continue;
      if (length > MAX_STORE_LENGTH) throw new Damage('over_limit');
      payloads.c2pa.push(await payloads.readFrom(file, start, length));
    }
  } catch (error) {
    payloads.c2pa.length = 0;
    throw error;
  }
}

/** Where the manifest store of a `uuid` box is; null for a box of another use, such as C2PA's own Merkle boxes. */
async function locateStore(
  file: BoundedReader,
  start: number,
  length: number,
  payloads: MetadataPayloads,
): Promise<ManifestStore | null> {
  const probe = await file.read(start, Math.min(UUID_PROBE, length));
  if (!startsWith(probe, C2PA_UUID)) return null;
  payloads.hasC2pa = true;

  const bytes = new CheckedBytes(probe, 'damaged_c2pa');
  const purposeStart = C2PA_UUID.length + VERSION_LENGTH;
  const purposeEnd = bytes.indexOfNul(purposeStart);
  const purpose = bytes.text(purposeStart, purposeEnd - purposeStart);
  const isUpdate = purpose === 'update';
  if (!isUpdate && purpose !== 'manifest' && purpose !== 'original') return null;

  const skipped = purposeEnd + 1 + (isUpdate ? 0 : MERKLE_OFFSET_LENGTH);
  return { isUpdate, start: start + skipped, length: skipped > length ? null : length - skipped };
}

function checked(bytes: Uint8Array): CheckedBytes {
  return new CheckedBytes(bytes, 'damaged_structure');
}

/** The header of the box at `offset`. The box must fit in the `available` bytes from there to the end of its parent. */
function readBoxHeader(bytes: CheckedBytes, offset: number, available: number): Box {
  const type = bytes.text(offset + 4, 4);
  let length = bytes.u32(offset);
  let headerLength = BOX_HEADER_LENGTH;

  if (length === 1) {
    // Rounded above 2^53, but never down to a length that fits.
    length = Number(bytes.u64(offset + BOX_HEADER_LENGTH));
    headerLength = LARGE_BOX_HEADER_LENGTH;
  } else if (length === 0) {
    length = available; // Up to the end of its parent.
  }

  if (length < headerLength || length > available) throw new Damage('damaged_structure');
  return { type, length, headerLength };
}

/** The boxes from `offset` to the end of a parent already in memory, each with its content. `count` is called before each one is walked. */
function* childBoxes(
  parent: CheckedBytes,
  offset: number,
  maxBoxes: number,
  count: () => void,
): Generator<{ readonly type: string; readonly content: Uint8Array }> {
  for (let boxes = 0; offset + BOX_HEADER_LENGTH <= parent.length; boxes++) {
    if (boxes === maxBoxes) throw new Damage('over_limit');
    count();

    const { type, length, headerLength } = readBoxHeader(parent, offset, parent.length - offset);
    yield { type, content: parent.slice(offset + headerLength, length - headerLength) };
    offset += length;
  }
}

function countChild(walk: Walk): void {
  if (++walk.children > MAX_FILE_CHILDREN) throw new Damage('over_limit');
}

function countItem(walk: Walk): void {
  if (++walk.items > MAX_FILE_ITEMS) throw new Damage('over_limit');
}

/** Reads the EXIF and XMP items of a `meta` box. A damaged item spoils only itself. */
async function readItems(
  file: BoundedReader,
  meta: CheckedBytes,
  payloads: MetadataPayloads,
  walk: Walk,
): Promise<void> {
  meta.slice(0, VERSION_LENGTH);
  const boxes = new Map<string, Uint8Array>();
  for (const { type, content } of childBoxes(meta, VERSION_LENGTH, MAX_BOXES, () => countChild(walk))) {
    if (!boxes.has(type)) boxes.set(type, content);
  }

  const iinf = boxes.get('iinf');
  const iloc = boxes.get('iloc');
  if (!iinf || !iloc) return;

  const kinds = findItems(checked(iinf), walk);
  if (kinds.size === 0) return;

  const idat = checked(boxes.get('idat') ?? new Uint8Array());
  for (const [id, location] of locateItems(checked(iloc), walk)) {
    const kind = kinds.get(id);
    if (!kind) continue;
    try {
      payloads[kind].push(await readItem(file, idat, location, kind, payloads));
    } catch (error) {
      walk.damage.note(error);
    }
  }
}

/** Reads an item, of an EXIF one only the TIFF block. Nothing is read before all its extents and the caps are checked. */
async function readItem(
  file: BoundedReader,
  idat: CheckedBytes,
  location: ItemLocation,
  kind: ItemKind,
  payloads: MetadataPayloads,
): Promise<Uint8Array> {
  const end = location.isInIdat ? idat.length : file.size;
  let total = 0;
  for (const { offset, length } of location.extents) {
    if (length > MAX_ITEM_LENGTH - total) throw new Damage('over_limit');
    if (offset > end || length > end - offset) throw new Damage('damaged_structure');
    total += length;
  }

  let start = 0;
  if (kind === 'exif') {
    // It starts with the number of bytes to skip before the TIFF block.
    start = 4 + checked(await readRange(file, idat, location, 0, Math.min(4, total))).u32(0);
    if (start > total) throw new Damage('damaged_structure');
  }
  payloads.checkRoom(total - start);
  return payloads.admit(await readRange(file, idat, location, start, total - start));
}

/** A copy of `length` bytes of an item from `start`, which must be in it, joined across its extents. */
async function readRange(
  file: BoundedReader,
  idat: CheckedBytes,
  { isInIdat, extents }: ItemLocation,
  start: number,
  length: number,
): Promise<Uint8Array> {
  const range = new Uint8Array(length);
  let done = 0;
  let skipped = start;
  for (const extent of extents) {
    if (done === length) break;
    if (skipped >= extent.length) {
      skipped -= extent.length;
      continue;
    }
    const offset = extent.offset + skipped;
    const taken = Math.min(extent.length - skipped, length - done);
    range.set(isInIdat ? idat.slice(offset, taken) : await file.read(offset, taken), done);
    done += taken;
    skipped = 0;
  }
  return range;
}

/** The EXIF and XMP items that `iinf` lists, by item ID. */
function findItems(iinf: CheckedBytes, walk: Walk): ReadonlyMap<number, ItemKind> {
  // The entries follow their count, which is not needed: they fill the box.
  const start = VERSION_LENGTH + (iinf.u8(0) === 0 ? 2 : 4);
  const kinds = new Map<number, ItemKind>();

  for (const { type: boxType, content } of childBoxes(iinf, start, MAX_ITEMS, () => countItem(walk))) {
    const infe = checked(content);
    const version = infe.u8(0);
    if (boxType !== 'infe' || version < 2) continue; // Earlier versions have no item type.

    const idLength = version === 2 ? 2 : 4;
    const id = idLength === 2 ? infe.u16(VERSION_LENGTH) : infe.u32(VERSION_LENGTH);
    const typeStart = VERSION_LENGTH + idLength + 2; // After the protection index.
    const type = infe.text(typeStart, 4);

    if (type === 'Exif') {
      kinds.set(id, 'exif');
    } else if (type === 'mime') {
      const nameEnd = infe.indexOfNul(typeStart + 4);
      const contentTypeEnd = infe.indexOfNul(nameEnd + 1);
      // Decoded in one go: it can be as long as the whole `meta` box.
      const contentType = new TextDecoder('latin1').decode(infe.slice(nameEnd + 1, contentTypeEnd - nameEnd - 1));
      if (trimAscii(contentType).toLowerCase() === XMP_CONTENT_TYPE) kinds.set(id, 'xmp');
    }
  }

  return kinds;
}

/**
 * Where the items are, from `iloc`, by item ID. Left out are those stored in
 * another file, built from other items (construction method 2), or with an
 * extent of unknown length. An item with too many extents or a false offset is
 * damage of that item only. Past the file's cap on items or on extents, which
 * count every item, wanted or not, no item of this box is located.
 */
function locateItems(iloc: CheckedBytes, walk: Walk): ReadonlyMap<number, ItemLocation> {
  const version = iloc.u8(0);
  if (version > 2) throw new Damage('damaged_structure');

  let position = VERSION_LENGTH;
  const integer = (length: number): number => {
    const value = length === 1 ? iloc.u8(position) : length === 2 ? iloc.u16(position) : iloc.u32(position);
    position += length;
    return value;
  };
  /** A field whose length the box gives: 0, 4 or 8 bytes. */
  const sized = (length: number): bigint => {
    if (length === 0) return 0n;
    if (length === 4) return BigInt(integer(4));
    if (length !== 8) throw new Damage('damaged_structure');
    const value = iloc.u64(position);
    position += length;
    return value;
  };

  const sizes = integer(1);
  const moreSizes = integer(1);
  const [offsetLength, lengthLength] = [sizes >> 4, sizes & 0x0f];
  const [baseLength, indexLength] = [moreSizes >> 4, version > 0 ? moreSizes & 0x0f : 0];

  const idLength = version < 2 ? 2 : 4;
  const count = integer(idLength);
  if (count > MAX_ITEMS) throw new Damage('over_limit');

  const locations = new Map<number, ItemLocation>();
  for (let index = 0; index < count; index++) {
    countItem(walk);
    const id = integer(idLength);
    const method = version > 0 ? integer(2) & 0x0f : 0;
    const otherFile = integer(2);
    const base = sized(baseLength);
    const extentCount = integer(2);
    if (extentCount > MAX_EXTENTS) {
      walk.damage.note(new Damage('over_limit'));
      position += extentCount * (indexLength + offsetLength + lengthLength);
      continue;
    }

    walk.extents += extentCount;
    if (walk.extents > MAX_FILE_EXTENTS) throw new Damage('over_limit');

    const extents: Extent[] = [];
    let isFalse = false;
    for (let extent = 0; extent < extentCount; extent++) {
      position += indexLength;
      const offset = base + sized(offsetLength);
      isFalse ||= offset > MAX_OFFSET;
      // Rounded above 2^53, which is past the end of any file all the same.
      extents.push({ offset: Number(offset), length: Number(sized(lengthLength)) });
    }

    if (isFalse) {
      walk.damage.note(new Damage('damaged_structure'));
      continue;
    }
    const isKnown = extents.length > 0 && extents.every(({ length }) => length > 0);
    if (method <= 1 && otherFile === 0 && isKnown) locations.set(id, { isInIdat: method === 1, extents });
  }
  return locations;
}
