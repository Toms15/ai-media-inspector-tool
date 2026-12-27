import type { Dimensions } from '../domain/dimensions.ts';
import type { BoundedReader } from './bounded-reader.ts';
import { latin1Bytes, startsWith } from './bytes.ts';
import { ftypLength, isAvifOrHeif, readIsobmff, readIsobmffDimensions } from './isobmff.ts';
import { readJpeg, readJpegDimensions } from './jpeg.ts';
import type { MetadataPayloads } from './payloads.ts';
import { PNG_SIGNATURE, readPng, readPngDimensions } from './png.ts';
import { readWebp, readWebpDimensions } from './webp.ts';

/**
 * Walks one image format's structure and puts the metadata it finds into the
 * payloads. On Damage, what it put there before stays.
 */
export type ContainerReader = (file: BoundedReader, payloads: MetadataPayloads) => Promise<void>;

interface ImageFormat {
  /** Whether the file's head is this format's. */
  readonly matches: (head: Uint8Array) => boolean;
  readonly read: ContainerReader;
  /** The dimensions the file declares; null when they are not where the format has them. May end in Damage. */
  readonly readDimensions: (file: BoundedReader) => Promise<Dimensions | null>;
}

/** Bytes read to tell the format, unless they start an `ftyp` box: then the head is the whole box. */
export const HEAD_LENGTH = 12;

const JPEG_SIGNATURE = latin1Bytes('\xff\xd8\xff');
const RIFF_SIGNATURE = latin1Bytes('RIFF');
const WEBP_FORM = latin1Bytes('WEBP');

export const isJpeg = (head: Uint8Array): boolean => startsWith(head, JPEG_SIGNATURE);
export const isPng = (head: Uint8Array): boolean => startsWith(head, PNG_SIGNATURE);
export const isWebp = (head: Uint8Array): boolean =>
  startsWith(head, RIFF_SIGNATURE) && startsWith(head.subarray(8), WEBP_FORM);

/** The formats the detector reads. Any other one is `unsupported`. */
const FORMATS: readonly ImageFormat[] = [
  { matches: isJpeg, read: readJpeg, readDimensions: readJpegDimensions },
  { matches: isPng, read: readPng, readDimensions: readPngDimensions },
  { matches: isWebp, read: readWebp, readDimensions: readWebpDimensions },
  { matches: isAvifOrHeif, read: readIsobmff, readDimensions: readIsobmffDimensions },
];

/** The file's format, told from its first bytes and never from its name; null for any other format. */
export async function findFormat(file: BoundedReader): Promise<ImageFormat | null> {
  let head = await file.read(0, Math.min(HEAD_LENGTH, file.size));
  const boxLength = ftypLength(head, file.size);
  if (boxLength !== null) head = await file.read(0, boxLength);
  return FORMATS.find((format) => format.matches(head)) ?? null;
}
