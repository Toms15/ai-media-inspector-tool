import { findRefusal, mark, type Declaration, type MarkOutcome, type Refused } from '@imprinta/core';
import { isSameVersion } from './file-version.ts';
import type { ScannedImage } from './scan.ts';

const UNREADABLE: Refused = { outcome: 'refused', reason: 'unreadable', existing: null };

/** Why an image cannot be marked whatever is declared, or null when it depends on that. */
export async function refusalOf(image: ScannedImage): Promise<Refused | null> {
  if (image.markable) return ofScannedFile(image, (file) => findRefusal(file, image.result));
  // No version was kept of one that is never marked. If now nothing is against it, it has changed.
  try {
    return (await findRefusal(await image.open(), image.result)) ?? UNREADABLE;
  } catch {
    return UNREADABLE;
  }
}

/** Makes the Marked copy of an image. */
export function markImage(image: ScannedImage, declaration: Declaration): Promise<MarkOutcome> {
  return ofScannedFile(image, (file) => mark(file, declaration));
}

/** What `read` gives of an image's file, if it is still the one that was scanned. */
async function ofScannedFile<Result>(
  { open, markable }: ScannedImage,
  read: (file: File) => Promise<Result>,
): Promise<Result | Refused> {
  try {
    const file = await open();
    const result = await read(file);
    // After, so that a change while it was being read counts too.
    return markable && (await isSameVersion(file, markable)) ? result : UNREADABLE;
  } catch {
    return UNREADABLE;
  }
}
