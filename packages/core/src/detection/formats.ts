import type { BoundedReader } from './bounded-reader.ts';
import { latin1Bytes, startsWith } from './bytes.ts';
import { readJpeg } from './jpeg.ts';
import type { MetadataPayloads } from './payloads.ts';
import { PNG_SIGNATURE, readPng } from './png.ts';

/**
 * Walks one image format's structure and puts the metadata it finds into the
 * payloads. On Damage, what it put there before stays.
 */
export type ContainerReader = (file: BoundedReader, payloads: MetadataPayloads) => Promise<void>;

interface ImageFormat {
  /** Whether the file's first bytes, at most HEAD_LENGTH, are this format's. */
  readonly matches: (head: Uint8Array) => boolean;
  readonly read: ContainerReader;
}

/** Bytes read to tell the format. */
const HEAD_LENGTH = 12;

const JPEG_SIGNATURE = latin1Bytes('\xff\xd8\xff');

/** The formats the detector reads. Any other one is `unsupported`. */
const FORMATS: readonly ImageFormat[] = [
  { matches: (head) => startsWith(head, JPEG_SIGNATURE), read: readJpeg },
  { matches: (head) => startsWith(head, PNG_SIGNATURE), read: readPng },
];

/** The reader for the file's format, told from its first bytes and never from its name; null for any other format. */
export async function findContainerReader(file: BoundedReader): Promise<ContainerReader | null> {
  const head = await file.read(0, Math.min(HEAD_LENGTH, file.size));
  return FORMATS.find((format) => format.matches(head))?.read ?? null;
}
