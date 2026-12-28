/** Bytes kept from the end of a file: enough to tell two images apart, and little for each image of a Report. */
const TAIL_LENGTH = 64;

/** What tells whether a file is still the one that was scanned. */
export interface FileVersion {
  readonly size: number;
  readonly lastModified: number;
  /** Null when it could not be read: then no file is the same. */
  readonly tail: Uint8Array | null;
}

export async function versionOf(file: File): Promise<FileVersion> {
  const { size, lastModified } = file;
  return { size, lastModified, tail: await readTail(file) };
}

/**
 * The size and the date are not enough: for a chosen file Firefox, and at times
 * WebKit, keep those it had and read the new bytes up to the old size. So the
 * bytes that were at its end are compared too. What this cannot see is a change
 * that leaves all three as they were.
 */
export async function isSameVersion(file: File, { size, lastModified, tail }: FileVersion): Promise<boolean> {
  if (file.size !== size || file.lastModified !== lastModified || tail === null) return false;
  const now = await readTail(file);
  return now !== null && now.every((byte, index) => byte === tail[index]);
}

/** The last bytes, or null when they cannot be read or are fewer than the size says. */
async function readTail(file: File): Promise<Uint8Array | null> {
  const start = Math.max(0, file.size - TAIL_LENGTH);
  try {
    const bytes = new Uint8Array(await file.slice(start).arrayBuffer());
    return bytes.length === file.size - start ? bytes : null;
  } catch {
    return null;
  }
}
