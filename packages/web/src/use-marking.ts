import { useEffect, useRef, useState } from 'react';
import type { Declaration, MarkOutcome } from '@imprinta/core';
import { downloadedCopyName } from '@imprinta/report';
import { download } from './download.ts';
import { markImage } from './mark-image.ts';
import type { ScannedImage } from './scan.ts';

/** Makes the Marked copy of one image and has the browser save it. Another image needs another component. */
export function useMarking(image: ScannedImage) {
  const [state, setState] = useState<MarkOutcome | 'working' | null>(null);
  /** The name of the copy. */
  const copy = downloadedCopyName(image.path.slice(image.path.lastIndexOf('/') + 1));

  // A result that comes once the image has gone from the page, or another is in its place, is dropped.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const start = async (declaration: Declaration): Promise<void> => {
    if (state === 'working') return;
    setState('working');
    const outcome = await markImage(image, declaration);
    if (!isShown.current) return;
    if (outcome.outcome === 'marked') download(outcome.file, copy);
    setState(outcome);
  };
  return { state, copy, start, clear: () => setState(null) };
}
