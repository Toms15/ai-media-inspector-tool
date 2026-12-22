import type { BoundedReader } from './bounded-reader.ts';
import { CheckedBytes } from './bytes.ts';
import { Damage } from './damage.ts';
import type { MetadataPayloads } from './payloads.ts';

/** Most chunks walked. */
const MAX_CHUNKS = 16384;

/** `RIFF`, its size and `WEBP`. */
const FILE_HEADER_LENGTH = 12;

/** A chunk's type and size, 4 bytes each. */
const CHUNK_HEADER_LENGTH = 8;

/**
 * Walks the RIFF chunks. The flags that announce metadata are not trusted: a
 * chunk counts wherever it is.
 */
export async function readWebp(file: BoundedReader, payloads: MetadataPayloads): Promise<void> {
  const riffLength = littleEndian(await file.read(4, 4)).u32(0); // Counts from `WEBP`.
  if (riffLength < 4 || riffLength > file.size - 8) throw new Damage('damaged_structure');

  const end = 8 + riffLength;
  let offset = FILE_HEADER_LENGTH;

  // Fewer bytes left than a chunk header are padding.
  for (let chunks = 0; offset + CHUNK_HEADER_LENGTH <= end; chunks++) {
    if (chunks === MAX_CHUNKS) throw new Damage('over_limit');

    const header = littleEndian(await file.read(offset, CHUNK_HEADER_LENGTH));
    const type = header.text(0, 4);
    const length = header.u32(4);
    const start = offset + CHUNK_HEADER_LENGTH;
    if (length > end - start) throw new Damage('damaged_structure');

    if (type === 'EXIF') payloads.exif.push(payloads.admit(await file.read(start, length)));
    else if (type === 'XMP ') payloads.xmp.push(payloads.admit(await file.read(start, length)));
    else if (type === 'C2PA') {
      payloads.hasC2pa = true;
      payloads.c2pa.push(payloads.admit(await file.read(start, length)));
    }

    offset = start + length + (length % 2); // Chunks start at even offsets.
  }
}

function littleEndian(bytes: Uint8Array): CheckedBytes {
  return new CheckedBytes(bytes, 'damaged_structure', true);
}
