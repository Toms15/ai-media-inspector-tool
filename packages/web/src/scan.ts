import { detect, isMarkable, UNREADABLE, type DetectionResult } from '@imprinta/core';
import { countImage, isIgnored, NO_COUNTS, type Counts } from '@imprinta/report';
import type { FoundFile } from './files.ts';

/** Shortest time between two updates of the page, in milliseconds. */
const UPDATE_INTERVAL = 100;

export interface ScannedImage {
  readonly path: string;
  /** The file itself, for its thumbnail and its Marked copy: it is held as long as the Report. */
  readonly open: FoundFile['open'];
  readonly result: DetectionResult;
  /** What tells whether the file is still the one that was read, when Marker writing is offered for it. Null when it is not. */
  readonly markable: { readonly size: number; readonly lastModified: number } | null;
}

export interface ScanOutcome {
  readonly images: readonly ScannedImage[];
  readonly counts: Counts;
  /** Whether it was cancelled before the last file. */
  readonly isPartial: boolean;
}

/**
 * Reads the files one at a time. It runs in the page and not in a worker: one
 * loaded from a file would not be under the page's CSP, and one made from a
 * `blob:` URL would need a looser CSP. Cancelling takes effect after the current file.
 */
export async function scan(
  files: readonly FoundFile[],
  signal: AbortSignal,
  onProgress: (filesRead: number, counts: Counts) => void,
): Promise<ScanOutcome> {
  const images: ScannedImage[] = [];
  let counts = NO_COUNTS;
  let filesRead = 0;
  let lastUpdate = performance.now();

  for (const { path, open } of files) {
    if (signal.aborted) return { images, counts, isPartial: true };

    const { result, markable } = await read(open);
    filesRead++;
    if (!isIgnored(path.slice(path.lastIndexOf('/') + 1), result)) {
      images.push({ path, open, result, markable });
      counts = countImage(counts, result);
    }

    if (performance.now() - lastUpdate >= UPDATE_INTERVAL) {
      onProgress(filesRead, counts);
      await nextTask();
      lastUpdate = performance.now();
    }
  }
  return { images, counts, isPartial: false };
}

async function read(open: FoundFile['open']): Promise<Pick<ScannedImage, 'result' | 'markable'>> {
  let file: File;
  try {
    file = await open();
    // Chromium gives a size of 0 to a file that is gone too: only reading it tells.
    if (file.size === 0 && !(await isEmpty(file))) return { result: UNREADABLE, markable: null };
  } catch {
    return { result: UNREADABLE, markable: null };
  }
  const result = await detect(file);
  const { size, lastModified } = file;
  return { result, markable: (await isMarkable(file, result)) ? { size, lastModified } : null };
}

/**
 * Whether a file has no bytes. Rejects when it cannot be read. It asks for the
 * first bytes alone: `arrayBuffer` would load all of a file that has grown since
 * it was chosen.
 */
async function isEmpty(file: File): Promise<boolean> {
  const reader = file.stream().getReader();
  const { done } = await reader.read();
  await reader.cancel();
  return done;
}

/** Lets the browser handle clicks and draw. Unlike a timer, it is not slowed down in a background tab. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}
