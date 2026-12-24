import { decodeUtf8, trimAscii } from '../domain/text.ts';
import { CheckedBytes, latin1Bytes, startsWith } from './bytes.ts';
import { Damage } from './damage.ts';

/** Most image resources, or datasets, walked in one block. */
const MAX_RECORDS = 4096;

const RESOURCE_SIGNATURE = latin1Bytes('8BIM');

/** The image resource that holds IPTC IIM. */
const IPTC_RESOURCE = 0x0404;

const DATASET_MARKER = 0x1c;

/** Record 2, the application record, holds every dataset read. */
const APPLICATION_RECORD = 2;
const ORIGINATING_PROGRAM = 65;

/** The IPTC values the detector uses: untrusted text, trimmed and never blank. */
export interface IptcFacts {
  readonly programs: readonly string[];
}

/** The IIM blocks in Photoshop image resources. One false length spoils them all. */
export function findIimBlocks(resources: Uint8Array): Uint8Array[] {
  const bytes = new CheckedBytes(resources, 'damaged_iptc');
  const blocks: Uint8Array[] = [];
  let offset = 0;

  for (let index = 0; offset + 12 <= bytes.length && index < MAX_RECORDS; index++) {
    if (!startsWith(bytes.slice(offset, 4), RESOURCE_SIGNATURE)) break;

    const id = bytes.u16(offset + 4);
    const nameLength = 1 + bytes.u8(offset + 6); // With the byte that states it.
    const sizeOffset = offset + 6 + nameLength + (nameLength % 2);
    const size = bytes.u32(sizeOffset);
    const data = bytes.slice(sizeOffset + 4, size);
    if (id === IPTC_RESOURCE) blocks.push(data);

    offset = sizeOffset + 4 + size + (size % 2);
  }
  return blocks;
}

/**
 * The IIM blocks in the IPTC profiles ImageMagick keeps in PNG text: image
 * resources, or else one IIM block alone. A false length in the resources
 * spoils only its own profile, and the first one is given back as the damage.
 */
export function findProfileBlocks(profiles: readonly Uint8Array[]): { blocks: Uint8Array[]; damage: Damage | null } {
  const blocks: Uint8Array[] = [];
  let damage: Damage | null = null;

  for (const profile of profiles) {
    if (!startsWith(profile, RESOURCE_SIGNATURE)) {
      blocks.push(profile);
      continue;
    }
    try {
      blocks.push(...findIimBlocks(profile));
    } catch (error) {
      if (!(error instanceof Damage)) throw error;
      damage ??= error;
    }
  }
  return { blocks, damage };
}

/** Reads the datasets of one IIM block. */
export function parseIim(iim: Uint8Array): IptcFacts {
  const bytes = new CheckedBytes(iim, 'damaged_iptc');
  const programs: string[] = [];
  let offset = 0;

  for (let index = 0; offset + 5 <= bytes.length && index < MAX_RECORDS; index++) {
    if (bytes.u8(offset) !== DATASET_MARKER) break;

    const size = bytes.u16(offset + 3);
    // An extended dataset holds large binary data, never a name: the walk ends there.
    if (size >= 0x8000) break;

    const value = bytes.slice(offset + 5, size);
    if (bytes.u8(offset + 1) === APPLICATION_RECORD && bytes.u8(offset + 2) === ORIGINATING_PROGRAM) {
      const program = trimAscii(decodeUtf8(value));
      if (program !== '') programs.push(program);
    }

    offset += 5 + size;
  }
  return { programs };
}
