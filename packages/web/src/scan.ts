import { detect } from '@ai-media-inspector/core';
import {
  countStatus,
  isIgnored,
  NO_IMAGES,
  UNREADABLE,
  type Reading,
  type StatusCounts,
} from '@ai-media-inspector/report';
import type { FoundFile } from './files.ts';

/** Shortest time between two updates of the page, in milliseconds. */
const UPDATE_INTERVAL = 100;

export interface ScannedImage {
  readonly path: string;
  readonly reading: Reading;
}

export interface ScanOutcome {
  readonly images: readonly ScannedImage[];
  readonly counts: StatusCounts;
  /** Whether it was cancelled before the last file. */
  readonly isPartial: boolean;
}

/**
 * Reads the files one at a time. It runs in the page and not in a worker, which
 * would not be under the page's CSP. Cancelling takes effect after the current file.
 */
export async function scan(
  files: readonly FoundFile[],
  signal: AbortSignal,
  onProgress: (filesRead: number, counts: StatusCounts) => void,
): Promise<ScanOutcome> {
  const images: ScannedImage[] = [];
  let counts = NO_IMAGES;
  let filesRead = 0;
  let lastUpdate = performance.now();

  for (const { path, open } of files) {
    if (signal.aborted) return { images, counts, isPartial: true };

    const reading = await read(open);
    filesRead++;
    if (!isIgnored(path.slice(path.lastIndexOf('/') + 1), reading)) {
      images.push({ path, reading });
      counts = countStatus(counts, reading.status);
    }

    if (performance.now() - lastUpdate >= UPDATE_INTERVAL) {
      onProgress(filesRead, counts);
      await nextTask();
      lastUpdate = performance.now();
    }
  }
  return { images, counts, isPartial: false };
}

async function read(open: FoundFile['open']): Promise<Reading> {
  let file: File;
  try {
    file = await open();
  } catch {
    return UNREADABLE;
  }
  return detect(file);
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
