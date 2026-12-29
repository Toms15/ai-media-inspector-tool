import type { Reading } from './reading.ts';

/**
 * Extensions of image formats, camera raw files included. They only decide
 * whether a file the detector does not recognise is worth reporting: the format
 * itself is always told from the bytes.
 */
const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set([
  ...['jpg', 'jpeg', 'jpe', 'jfif', 'png', 'apng', 'webp', 'avif', 'heic', 'heif', 'hif'],
  ...['gif', 'bmp', 'tif', 'tiff', 'svg', 'ico', 'jp2', 'jxl', 'psd'],
  ...['arw', 'cr2', 'cr3', 'dng', 'nef', 'orf', 'raf', 'rw2'],
]);

/**
 * Whether a Scan leaves a file out of its Report because it is not an image:
 * its bytes are of no known format, or there are none, and its name does not
 * say it is an image either. A file that could not be read is never left out,
 * since nothing tells what it is.
 */
export function isIgnored(fileName: string, reading: Reading): boolean {
  const isUnrecognised = reading.status === 'unsupported' || reading.error_reason === 'empty_file';
  return isUnrecognised && !hasImageExtension(fileName);
}

export function hasImageExtension(fileName: string): boolean {
  return IMAGE_EXTENSIONS.has(extensionOf(fileName));
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase();
}
