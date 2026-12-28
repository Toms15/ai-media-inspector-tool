import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { NO_COUNTS, type Counts, type Texts } from '@imprinta/report';
import type { Listing } from './files.ts';
import { scan, type ScannedImage } from './scan.ts';

/** The running Scan. */
export interface Running {
  readonly filesRead: number;
  /** Null while the files are being listed. */
  readonly totalFiles: number | null;
  readonly isCancelling: boolean;
}

/** What the page shows of a Scan, running or ended. */
export interface Report {
  /** The same from the start of a Scan to its end, and of no other. */
  readonly id: number;
  readonly counts: Counts;
  /** Empty until the Scan ends. */
  readonly images: readonly ScannedImage[];
  readonly unreadableFolders: number;
  readonly isPartial: boolean;
}

/** Gives the files to scan. It never rejects. */
export type ListFiles = (signal: AbortSignal) => Listing | Promise<Listing>;

interface ScanState {
  readonly running: Running | null;
  readonly report: Report | null;
  /** What the live region says, in any language. */
  readonly message: (texts: Texts) => string;
}

/**
 * The Scan the page shows. It runs outside React, which hears of it only when
 * `scan` calls back, a few times a second, and gets the images once, at the end.
 *
 * `focusNext` is for whoever was using a control that a step has taken away:
 * it gives the focus to the next one.
 */
export function useScan(focusNext: (isRunning: boolean) => void) {
  const [state, setState] = useState<ScanState>({ running: null, report: null, message: () => '' });
  const controller = useRef<AbortController | null>(null);
  const lastId = useRef(0);

  /** Runs a Scan of what `list` gives. Does nothing while another one runs. */
  const start = useCallback(
    async (list: ListFiles): Promise<void> => {
      if (controller.current) return;
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      const id = ++lastId.current;

      // At once, so that the page is up to date before the next file is read.
      const show = (next: ScanState) => {
        const focused = document.activeElement;
        flushSync(() => setState(next));
        if (focused?.isConnected === false) focusNext(next.running !== null);
      };

      let message: ScanState['message'] = (texts) => texts.page.listing;
      show({
        running: { filesRead: 0, totalFiles: null, isCancelling: false },
        report: { id, counts: NO_COUNTS, images: [], unreadableFolders: 0, isPartial: false },
        message,
      });

      const { files, unreadableFolders, isPartial: isListingPartial } = await list(signal);
      let tenths = 0;
      const outcome = await scan(files, signal, (filesRead, counts) => {
        const reached = Math.floor((filesRead / files.length) * 10);
        if (signal.aborted) message = cancelling;
        else if (reached > tenths) {
          tenths = reached;
          message = (texts) => texts.page.percentRead(texts.number(reached * 10));
        }
        show({
          running: { filesRead, totalFiles: files.length, isCancelling: signal.aborted },
          report: { id, counts, images: [], unreadableFolders, isPartial: false },
          message,
        });
      });

      controller.current = null;
      const { images, counts } = outcome;
      const ending = isListingPartial ? 'cancelled' : outcome.ending;
      show({
        running: null,
        report: { id, counts, images, unreadableFolders, isPartial: ending !== 'complete' },
        message: (texts) => texts.page[ending](texts.number(images.length)),
      });
    },
    [focusNext],
  );

  const cancel = () => {
    controller.current?.abort();
    setState((state) =>
      state.running ? { ...state, running: { ...state.running, isCancelling: true }, message: cancelling } : state,
    );
  };

  return { ...state, start, cancel };
}

function cancelling(texts: Texts): string {
  return texts.page.cancelling;
}
