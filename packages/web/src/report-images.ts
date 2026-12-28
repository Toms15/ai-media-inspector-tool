import { printable, type ImageGroup } from '@imprinta/report';
import type { ScannedImage } from './scan.ts';

/** An image as the Report lists it. */
export interface ListedImage extends ScannedImage {
  /** Its place in the Scan: the same path can come twice. */
  readonly index: number;
  /** Safe to show, as `folder` is. */
  readonly name: string;
  /** Empty for a file chosen by itself. */
  readonly folder: string;
  /** What a search looks in. */
  readonly searched: string;
}

/** A group with the images that the filters let through: at least one. */
export type ShownGroup = ImageGroup<ListedImage> & {
  /** How many it has without filters. */
  readonly total: number;
};

export function listedImages(images: readonly ScannedImage[]): readonly ListedImage[] {
  return images.map((image, index) => {
    const { path } = image;
    const slash = path.lastIndexOf('/');
    const name = printable(path.slice(slash + 1));
    const folder = printable(path.slice(0, Math.max(slash, 0)));
    return { ...image, index, name, folder, searched: searchable(`${folder}/${name}`) };
  });
}

/** Whether every word of a search is in the path of an image, in any order. */
export function isFound(words: readonly string[], { searched }: ListedImage): boolean {
  return words.every((word) => searched.includes(word));
}

export function wordsOf(search: string): readonly string[] {
  return searchable(search).split(/\s+/).filter(Boolean);
}

/** macOS can give the names of files with their accents apart from the letters, unlike a keyboard. */
function searchable(text: string): string {
  return text.normalize('NFC').toLowerCase();
}
