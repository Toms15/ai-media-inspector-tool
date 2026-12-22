import { trimAscii } from '../domain/text.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes, concatBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';
import type { MetadataPayloads } from './payloads.ts';
import { MAX_XMP_LENGTH } from './xmp.ts';

/** Most boxes walked at the top of the file, and as many inside `meta`. */
const MAX_BOXES = 1024;

/** Largest `meta` box read, header included. */
const MAX_META_LENGTH = 4 * 1024 * 1024;

/** Most items listed in `iinf` or `iloc`. */
const MAX_ITEMS = 4096;

/** Most extents of one item. */
const MAX_EXTENTS = 64;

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
  readonly length: number;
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
 * Walks the boxes at the top of an AVIF or HEIF file, and reads the EXIF and
 * XMP items its `meta` box lists, and its C2PA manifest store. An `update` box
 * holds the active manifest, so with one no other store counts; that is known
 * only once the walk ends.
 */
export async function readIsobmff(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  let offset = 0;
  const stores: ManifestStore[] = [];

  // Fewer bytes left than a box header are padding.
  for (let boxes = 0; offset + BOX_HEADER_LENGTH <= file.size; boxes++) {
    if (boxes === MAX_BOXES) throw new Damage('over_limit');

    const available = file.size - offset;
    const header = checked(await file.read(offset, Math.min(LARGE_BOX_HEADER_LENGTH, available)));
    const box = readBoxHeader(header, 0, available);

    if (box.type === 'meta') {
      if (box.length > MAX_META_LENGTH) throw new Damage('over_limit');
      const content = await file.read(offset + box.headerLength, box.length - box.headerLength);
      await readItems(file, checked(content), payloads);
    } else if (box.type === 'uuid') {
      const store = await locateStore(file, offset + box.headerLength, box.length - box.headerLength, payloads);
      if (store) stores.push(store);
    }

    offset += box.length;
  }

  const updates = stores.filter(({ isUpdate }) => isUpdate);
  for (const { start, length } of updates.length > 0 ? updates : stores) {
    payloads.c2pa.push(payloads.admit(await file.read(start, length)));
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
  if (skipped > length) throw new Damage('damaged_c2pa');
  return { isUpdate, start: start + skipped, length: length - skipped };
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

/** The boxes from `offset` to the end of a parent already in memory, each with its content. */
function* childBoxes(
  parent: CheckedBytes,
  offset: number,
  maxBoxes: number,
): Generator<{ readonly type: string; readonly content: Uint8Array }> {
  for (let boxes = 0; offset + BOX_HEADER_LENGTH <= parent.length; boxes++) {
    if (boxes === maxBoxes) throw new Damage('over_limit');

    const { type, length, headerLength } = readBoxHeader(parent, offset, parent.length - offset);
    yield { type, content: parent.slice(offset + headerLength, length - headerLength) };
    offset += length;
  }
}

/** Reads the EXIF and XMP items of a `meta` box. */
async function readItems(file: BoundedReader, meta: CheckedBytes, payloads: MetadataPayloads): Promise<void> {
  meta.slice(0, VERSION_LENGTH);
  const boxes = new Map<string, Uint8Array>();
  for (const { type, content } of childBoxes(meta, VERSION_LENGTH, MAX_BOXES)) {
    if (!boxes.has(type)) boxes.set(type, content);
  }

  const iinf = boxes.get('iinf');
  const iloc = boxes.get('iloc');
  if (!iinf || !iloc) return;

  const kinds = findItems(checked(iinf));
  if (kinds.size === 0) return;

  const idat = checked(boxes.get('idat') ?? new Uint8Array());
  for (const [id, { isInIdat, extents }] of locateItems(checked(iloc))) {
    const kind = kinds.get(id);
    if (!kind) continue;

    const parts: Uint8Array[] = [];
    let length = 0;
    for (const extent of extents) {
      length += extent.length;
      if (length > MAX_ITEM_LENGTH) throw new Damage('over_limit');
      parts.push(
        isInIdat ? idat.slice(extent.offset, extent.length) : await file.read(extent.offset, extent.length),
      );
    }
    const [only] = parts;
    const item = only && parts.length === 1 ? only : concatBytes(parts);

    if (kind === 'xmp') payloads.xmp.push(payloads.admit(item));
    else payloads.exif.push(payloads.admit(tiffBlock(item)));
  }
}

/** The TIFF block of an EXIF item, which starts with the number of bytes to skip before it. */
function tiffBlock(item: Uint8Array): Uint8Array {
  const bytes = checked(item);
  const start = 4 + bytes.u32(0);
  // A copy: a short block must not keep the whole item it was cut from in memory.
  return bytes.slice(start, bytes.length - start).slice();
}

/** The EXIF and XMP items that `iinf` lists, by item ID. */
function findItems(iinf: CheckedBytes): ReadonlyMap<number, ItemKind> {
  // The entries follow their count, which is not needed: they fill the box.
  const start = VERSION_LENGTH + (iinf.u8(0) === 0 ? 2 : 4);
  const kinds = new Map<number, ItemKind>();

  for (const { type: boxType, content } of childBoxes(iinf, start, MAX_ITEMS)) {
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
 * extent of unknown length.
 */
function locateItems(iloc: CheckedBytes): ReadonlyMap<number, ItemLocation> {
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
    const id = integer(idLength);
    const method = version > 0 ? integer(2) & 0x0f : 0;
    const otherFile = integer(2);
    const base = sized(baseLength);
    const extentCount = integer(2);
    if (extentCount > MAX_EXTENTS) throw new Damage('over_limit');

    if (offsetLength + lengthLength === 0) {
      // Extents of unknown length. They may take no bytes, so nothing but the caps would bound walking them.
      position += extentCount * indexLength;
      continue;
    }

    const extents: Extent[] = [];
    for (let extent = 0; extent < extentCount; extent++) {
      position += indexLength;
      const offset = base + sized(offsetLength);
      if (offset > MAX_OFFSET) throw new Damage('damaged_structure');
      // Rounded above 2^53, which is past the end of any file all the same.
      extents.push({ offset: Number(offset), length: Number(sized(lengthLength)) });
    }

    const isKnown = extents.length > 0 && extents.every(({ length }) => length > 0);
    if (method <= 1 && otherFile === 0 && isKnown) locations.set(id, { isInIdat: method === 1, extents });
  }
  return locations;
}
