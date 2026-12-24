import { decodeUtf8, trimAscii } from '../domain/text.ts';
import { CheckedBytes, latin1Text } from './bytes.ts';
import { Damage } from './damage.ts';

/** Most image resources walked in one file, whatever they hold. */
const MAX_RESOURCES = 4096;

/** Most datasets read in one file, whatever blocks they are in. */
const MAX_DATASETS = 4096;

/** The signature of the resources that can hold IPTC. */
const IPTC_SIGNATURE = '8BIM';

/** Every signature a resource is walked under (plugin ADR 0008). */
const RESOURCE_SIGNATURES: readonly string[] = [IPTC_SIGNATURE, 'PHUT', 'DCSR', 'AgHg', 'MeSa'];

/** The ID of the image resource that holds IPTC IIM, under IPTC_SIGNATURE only. */
const IPTC_RESOURCE = 0x0404;

const DATASET_MARKER = 0x1c;

/** Record 2, the application record, holds every dataset read. */
const APPLICATION_RECORD = 2;
const ORIGINATING_PROGRAM = 65;

/** The IPTC values the detector uses: untrusted text, trimmed and never blank. */
export interface IptcFacts {
  /** Each once. */
  readonly programs: readonly string[];
  /** The first damaged block, which gives nothing. The other ones are still read. */
  readonly damage: Damage | null;
}

/** Counts the records of one kind met in a file. One over the cap is Damage to the whole container. */
class RecordCount {
  readonly #max: number;
  #count = 0;

  constructor(max: number) {
    this.#max = max;
  }

  admit(): void {
    if (++this.#count > this.#max) throw new Damage('over_limit');
  }
}

/**
 * The IIM blocks in Photoshop image resources. A false length spoils them all,
 * and so do 12 or more bytes left that are neither a resource nor all zero, and
 * one more resource than MAX_RESOURCES: `counted` holds those met so far in the
 * file (plugin ADR 0008).
 */
export function findIimBlocks(resources: Uint8Array, counted = new RecordCount(MAX_RESOURCES)): Uint8Array[] {
  const bytes = new CheckedBytes(resources, 'damaged_iptc');
  const blocks: Uint8Array[] = [];
  let offset = 0;

  while (offset + 12 <= bytes.length) {
    const signature = bytes.text(offset, 4);
    if (!RESOURCE_SIGNATURES.includes(signature)) {
      if (isAllZero(resources.subarray(offset))) break;
      throw new Damage('damaged_iptc');
    }
    counted.admit();

    const id = bytes.u16(offset + 4);
    const nameLength = 1 + bytes.u8(offset + 6); // With the byte that states it.
    const sizeOffset = offset + 6 + nameLength + (nameLength % 2);
    const size = bytes.u32(sizeOffset);
    const data = bytes.slice(sizeOffset + 4, size);
    if (signature === IPTC_SIGNATURE && id === IPTC_RESOURCE) blocks.push(data);

    offset = sizeOffset + 4 + size + (size % 2);
  }
  return blocks;
}

/**
 * The IIM blocks in the IPTC profiles ImageMagick keeps in PNG text: image
 * resources, or one IIM block alone. A profile that is empty or all zero is
 * ignored. Any other start, or damage in the resources, spoils only its own
 * profile, and the first one is given back as the damage; past MAX_RESOURCES,
 * counted over all of them, no block is kept (plugin ADR 0008).
 */
export function findProfileBlocks(profiles: readonly Uint8Array[]): { blocks: Uint8Array[]; damage: Damage | null } {
  const blocks: Uint8Array[] = [];
  const counted = new RecordCount(MAX_RESOURCES);
  let damage: Damage | null = null;

  for (const profile of profiles) {
    if (profile[0] === DATASET_MARKER) {
      blocks.push(profile);
      continue;
    }
    if (!RESOURCE_SIGNATURES.includes(latin1Text(profile.subarray(0, 4)))) {
      if (!isAllZero(profile)) damage ??= new Damage('damaged_structure');
      continue;
    }
    try {
      blocks.push(...findIimBlocks(profile, counted));
    } catch (error) {
      if (!isPartDamage(error)) throw error;
      damage ??= error;
    }
  }
  return { blocks, damage };
}

/**
 * Reads the datasets of all the IIM blocks of a file. A false length, or 5 or
 * more bytes left that are neither a dataset nor all zero, spoil only their own
 * block, but past MAX_DATASETS the whole container is damage (plugin ADR 0008).
 */
export function parseIim(blocks: readonly Uint8Array[]): IptcFacts {
  const programs = new Set<string>();
  const datasets = new RecordCount(MAX_DATASETS);
  let damage: Damage | null = null;

  for (const block of blocks) {
    try {
      for (const program of readPrograms(block, datasets)) programs.add(program);
    } catch (error) {
      if (!isPartDamage(error)) throw error;
      damage ??= error;
    }
  }
  return { programs: [...programs], damage };
}

/** The Originating Programs of one IIM block. */
function readPrograms(iim: Uint8Array, datasets: RecordCount): string[] {
  const bytes = new CheckedBytes(iim, 'damaged_iptc');
  const programs: string[] = [];
  let offset = 0;

  while (offset + 5 <= bytes.length) {
    if (bytes.u8(offset) !== DATASET_MARKER) {
      if (isAllZero(iim.subarray(offset))) break;
      throw new Damage('damaged_iptc');
    }

    const size = bytes.u16(offset + 3);
    // An extended dataset holds large binary data, never a name: the walk ends there, and it is not counted.
    if (size >= 0x8000) break;
    datasets.admit();

    const value = bytes.slice(offset + 5, size);
    if (bytes.u8(offset + 1) === APPLICATION_RECORD && bytes.u8(offset + 2) === ORIGINATING_PROGRAM) {
      const program = trimAscii(decodeUtf8(value));
      if (program !== '') programs.push(program);
    }

    offset += 5 + size;
  }
  return programs;
}

/** Whether an error spoils only the block or profile it was met in: a cap passed spoils the whole container. */
function isPartDamage(error: unknown): error is Damage {
  return error instanceof Damage && error.reason !== 'over_limit';
}

/** Whether there are only zero bytes, or none: padding. */
function isAllZero(bytes: Uint8Array): boolean {
  return bytes.every((byte) => byte === 0);
}
