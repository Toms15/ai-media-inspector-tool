import type { Dimensions } from '../domain/dimensions.ts';
import { BoundedReader } from './bounded-reader.ts';
import { findFormat } from './formats.ts';

/**
 * The dimensions an image file declares, for a caller that has to know them
 * before it lets anything decode the file. Null when the format is not one the
 * detector reads, or when they are missing, zero or past damage. The file is
 * hostile input, and its pixels may be more than it declares.
 */
export async function readDimensions(file: Blob | Uint8Array): Promise<Dimensions | null> {
  try {
    const reader = new BoundedReader(file);
    const format = await findFormat(reader);
    const dimensions = (await format?.readDimensions(reader)) ?? null;
    return dimensions && dimensions.width > 0 && dimensions.height > 0 ? dimensions : null;
  } catch {
    // As for `detect`, nothing in a file is an exception for the caller.
    return null;
  }
}
