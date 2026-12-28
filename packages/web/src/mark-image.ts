import { mark, type Declaration, type MarkOutcome } from '@imprinta/core';
import type { ScannedImage } from './scan.ts';

const UNREADABLE: MarkOutcome = { outcome: 'refused', reason: 'unreadable', existing: null };

/** Makes the Marked copy of an image of the Report, if its file is still the one that was scanned. */
export async function markImage({ open, markable }: ScannedImage, declaration: Declaration): Promise<MarkOutcome> {
  try {
    // A dropped file is opened anew, and can be another one by now. One from a picker fails when it is read.
    const file = await open();
    if (file.size !== markable?.size || file.lastModified !== markable.lastModified) return UNREADABLE;
    return await mark(file, declaration);
  } catch {
    return UNREADABLE;
  }
}
