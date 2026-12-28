import { csvHeader, csvRow, type Texts } from '@imprinta/report';
import type { ScannedImage } from './scan.ts';

/** The address of the last file made. */
let last: string | null = null;

/**
 * Has the browser save a file the page has made. The link leads to bytes the
 * page already holds or reads from the disk, so nothing is requested.
 */
export function download(file: Blob, name: string): void {
  // Only now, so that no download is cut short, and at most one file stays in memory.
  if (last !== null) URL.revokeObjectURL(last);
  // To a file of no known type, such as one without an extension, browsers add an extension of their own.
  last = URL.createObjectURL(file.type === '' ? new Blob([file], { type: 'application/octet-stream' }) : file);

  const link = document.createElement('a');
  link.href = last;
  link.download = name;
  link.click();
}

/** Saves the CSV of these images, the same the command gives. */
export function downloadCsv(texts: Texts, images: readonly ScannedImage[], fileName: string): void {
  const lines = [csvHeader(texts), ...images.map(({ path, result }) => csvRow(texts, path, result))];
  download(new Blob(lines, { type: 'text/csv' }), fileName);
}
