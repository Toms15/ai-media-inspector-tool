import { CheckedBytes, latin1Bytes } from './bytes.ts';
import { Damage } from './damage.ts';

/** Largest manifest store read, in bytes. */
export const MAX_STORE_LENGTH = 4 * 1024 * 1024;

/** Most boxes walked inside one superbox. */
const MAX_BOXES = 1024;

/** Most manifests read from one store. */
const MAX_MANIFESTS = 128;

/** How the type UUID of every C2PA superbox ends, after a four-character code. */
const UUID_SUFFIX = '\0\x11\0\x10\x80\0\0\xaa\0\x38\x9b\x71';

/** The type UUID of a manifest store. */
export const STORE_UUID = latin1Bytes(`c2pa${UUID_SUFFIX}`);

/** The codes of a standard manifest, its deprecated form, an update manifest and a compressed one. */
const MANIFEST_CODES: readonly string[] = ['c2ma', 'c2md', 'c2um', 'c2cm'];

/** The first content box of a claim or an assertion that holds data. */
export interface Content {
  readonly type: 'cbor' | 'json';
  readonly bytes: Uint8Array;
}

/** Labels are untrusted, with one character per byte. */
export interface Assertion {
  readonly label: string;
  readonly content: Content;
}

export interface Manifest {
  readonly label: string;
  /** Whether it holds only Brotli data, which is not read. */
  readonly isCompressed: boolean;
  readonly claim: Content | null;
  readonly assertions: readonly Assertion[];
}

interface Box {
  readonly type: string;
  /** Where its content starts, after the header. */
  readonly start: number;
  readonly end: number;
}

/** What the description box, the first one in a superbox, says of it. */
interface Description {
  /** The four-character code of its type UUID, or nothing when that is not one of C2PA. */
  readonly code: string;
  readonly label: string;
  /** Where the other boxes start. */
  readonly start: number;
}

/**
 * Splits a C2PA manifest store into its manifests, in store order. Only the
 * fixed layout is walked (store, manifest, assertion store, assertion,
 * content), so no nesting can exhaust it. Boxes of another type are skipped,
 * and so are the bytes after the store, which ISOBMFF pads.
 */
export function splitStore(data: Uint8Array): readonly Manifest[] {
  if (data.length > MAX_STORE_LENGTH) throw new Damage('over_limit');

  const bytes = new CheckedBytes(data, 'damaged_c2pa');
  const store = readBox(bytes, 0, data.length);
  if (store.type !== 'jumb') throw new Damage('damaged_c2pa');
  const { code, label, start } = describe(bytes, store);
  if (code !== 'c2pa' || label !== 'c2pa') throw new Damage('damaged_c2pa');

  const manifests: Manifest[] = [];
  for (const box of superboxes(bytes, start, store.end)) {
    if (!MANIFEST_CODES.includes(box.code)) continue;
    if (manifests.length === MAX_MANIFESTS) throw new Damage('over_limit');
    manifests.push(readManifest(bytes, box));
  }
  return manifests;
}

function readManifest(bytes: CheckedBytes, { code, label, start, end }: Box & Description): Manifest {
  if (code === 'c2cm') return { label, isCompressed: true, claim: null, assertions: [] };

  let claim: Content | null = null;
  const assertions: Assertion[] = [];
  for (const box of superboxes(bytes, start, end)) {
    if (box.code === 'c2cl') {
      claim ??= findContent(bytes, box);
    } else if (box.code === 'c2as') {
      for (const assertion of superboxes(bytes, box.start, box.end)) {
        const content = findContent(bytes, assertion);
        if (content) assertions.push({ label: assertion.label, content });
      }
    }
  }
  return { label, isCompressed: false, claim, assertions };
}

function findContent(bytes: CheckedBytes, { start, end }: Box): Content | null {
  for (const { type, start: from, end: to } of readBoxes(bytes, start, end)) {
    if (type === 'cbor' || type === 'json') return { type, bytes: bytes.slice(from, to - from) };
  }
  return null;
}

/** The superboxes from `start` to `end`, each described; `start` is then that of the boxes inside it. */
function* superboxes(bytes: CheckedBytes, start: number, end: number): Generator<Box & Description> {
  for (const box of readBoxes(bytes, start, end)) {
    if (box.type === 'jumb') yield { ...box, ...describe(bytes, box) };
  }
}

function describe(bytes: CheckedBytes, box: Box): Description {
  const { type, start, end } = readBox(bytes, box.start, box.end);
  if (type !== 'jumd') throw new Damage('damaged_c2pa');

  const description = new CheckedBytes(bytes.slice(start, end - start), 'damaged_c2pa');
  const uuid = description.text(0, 16);
  const hasLabel = (description.u8(16) & 0x02) !== 0;
  return {
    code: uuid.endsWith(UUID_SUFFIX) ? uuid.slice(0, 4) : '',
    label: hasLabel ? description.text(17, description.indexOfNul(17) - 17) : '',
    start: end,
  };
}

/** The boxes from `start` to `end`, which they must fill. All are checked before any is used. */
function readBoxes(bytes: CheckedBytes, start: number, end: number): readonly Box[] {
  const boxes: Box[] = [];
  for (let offset = start; offset < end; ) {
    if (boxes.length === MAX_BOXES) throw new Damage('over_limit');
    const box = readBox(bytes, offset, end);
    boxes.push(box);
    offset = box.end;
  }
  return boxes;
}

/** The box at `offset`, which must end by `end`. A length of 0, "up to the end", is not allowed in a store. */
function readBox(bytes: CheckedBytes, offset: number, end: number): Box {
  let length = bytes.u32(offset);
  const type = bytes.text(offset + 4, 4);
  let headerLength = 8;
  if (length === 1) {
    // Rounded above 2^53, but never down to a length that fits.
    length = Number(bytes.u64(offset + 8));
    headerLength = 16;
  }
  if (length < headerLength || length > end - offset) throw new Damage('damaged_c2pa');
  return { type, start: offset + headerLength, end: offset + length };
}
