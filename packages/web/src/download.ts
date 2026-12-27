import { csvHeader, csvRow, type Texts } from '@ai-media-inspector/report';
import type { ScannedImage } from './scan.ts';

/** The address of the last CSV made. */
let last: string | null = null;

/**
 * Saves the CSV of these images, the same the command gives. The link leads to
 * bytes the page already holds, so nothing is requested: the browser only
 * writes them to disk.
 */
export function downloadCsv(texts: Texts, images: readonly ScannedImage[], fileName: string): void {
  // Only now, so that no download is cut short, and at most one CSV stays in memory.
  if (last !== null) URL.revokeObjectURL(last);
  const lines = [csvHeader(texts), ...images.map(({ path, result }) => csvRow(texts, path, result))];
  last = URL.createObjectURL(new Blob(lines, { type: 'text/csv' }));

  const link = document.createElement('a');
  link.href = last;
  link.download = fileName;
  link.click();
}
