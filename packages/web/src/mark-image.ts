import { mark, type Declaration, type MarkOutcome } from '@imprinta/core';
import { isSameVersion } from './file-version.ts';
import type { ScannedImage } from './scan.ts';

const UNREADABLE: MarkOutcome = { outcome: 'refused', reason: 'unreadable', existing: null };

/** Makes the Marked copy of an image of the Report, if its file is still the one that was scanned. */
export async function markImage({ open, markable }: ScannedImage, declaration: Declaration): Promise<MarkOutcome> {
  try {
    const file = await open();
    const outcome = await mark(file, declaration);
    // After, so that a change while it was being marked counts too.
    return markable && (await isSameVersion(file, markable)) ? outcome : UNREADABLE;
  } catch {
    return UNREADABLE;
  }
}
