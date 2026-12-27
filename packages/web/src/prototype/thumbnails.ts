// PROTOTYPE, throwaway: thumbnails as the real page would make them, under its present CSP. See NOTES.md.
import type { FoundFile } from '../files.ts';

/** Of a thumbnail, in pixels: twice its size on the page, for sharp screens. */
export const WIDTH = 128;
export const HEIGHT = 96;

/** Most pixels decoded at once, in all the pictures being decoded: at 4 bytes each, some 260 MB. */
const MAX_PIXELS = 64_000_000;
const MAX_BYTES = 100_000_000;
const MAX_DECODES = 3;
/** One side over the other. A longer strip would show nothing at this size, and makes a large bitmap even when resized. */
const MAX_RATIO = 10;
/** Thumbnails kept, 48 kB each. */
const MAX_KEPT = 200;

interface Request {
  readonly file: FoundFile;
  readonly onDone: (picture: ImageBitmap | null) => void;
  isWanted: boolean;
}

/** Makes thumbnails, a few at a time, the last asked for first, and keeps the last ones used. */
export class Thumbnails {
  /** From the least to the most recently used. Null when there is no picture to show. */
  readonly #kept = new Map<FoundFile, ImageBitmap | null>();
  #waiting: Request[] = [];
  #decodes = 0;
  #pixels = 0;
  #isClosed = false;

  /** Calls `onDone` with a bitmap to draw at once, and not to keep. Gives what takes the request back. */
  ask(file: FoundFile, onDone: Request['onDone']): () => void {
    const kept = this.#kept.get(file);
    if (kept !== undefined) {
      this.#keep(file, kept);
      onDone(kept);
      return () => {};
    }
    const request: Request = { file, onDone, isWanted: true };
    this.#waiting.push(request);
    this.#next();
    return () => {
      request.isWanted = false;
      this.#waiting = this.#waiting.filter((other) => other !== request);
    };
  }

  close(): void {
    this.#isClosed = true;
    this.#waiting = [];
    for (const picture of this.#kept.values()) picture?.close();
    this.#kept.clear();
  }

  #next(): void {
    while (this.#decodes < MAX_DECODES) {
      const request = this.#waiting.pop();
      if (!request) return;
      this.#decodes++;
      void this.#make(request).finally(() => {
        this.#decodes--;
        this.#next();
      });
    }
  }

  async #make(request: Request): Promise<void> {
    const picture = await this.#decode(request.file).catch(() => null);
    // A decode cannot be stopped: one no longer wanted is kept, for who scrolls back.
    if (this.#isClosed) return picture?.close();
    this.#keep(request.file, picture);
    if (request.isWanted) request.onDone(picture);
  }

  async #decode(found: FoundFile): Promise<ImageBitmap | null> {
    const file = await found.open();
    if (file.size > MAX_BYTES) return null;
    const size = await declaredSize(file);
    if (!size) return null;
    const { width, height } = size;
    const pixels = width * height;
    if (pixels === 0 || pixels > MAX_PIXELS || Math.max(width, height) / Math.min(width, height) > MAX_RATIO) return null;
    while (this.#pixels > 0 && this.#pixels + pixels > MAX_PIXELS) await new Promise((resolve) => setTimeout(resolve, 20));

    this.#pixels += pixels;
    try {
      // Covers the thumbnail also when EXIF turns the picture by a quarter.
      const resizeWidth = Math.min(width, Math.ceil(WIDTH * Math.max(1, width / height)));
      const whole = await createImageBitmap(file, { resizeWidth, resizeQuality: 'medium' });
      try {
        return await cropped(whole);
      } finally {
        whole.close();
      }
    } finally {
      this.#pixels -= pixels;
    }
  }

  #keep(file: FoundFile, picture: ImageBitmap | null): void {
    this.#kept.delete(file);
    this.#kept.set(file, picture);
    if (this.#kept.size <= MAX_KEPT) return;
    const [oldest, old] = this.#kept.entries().next().value!;
    this.#kept.delete(oldest);
    old?.close();
  }
}

/** The middle of a picture, as large as a thumbnail whatever its shape. */
async function cropped(picture: ImageBitmap): Promise<ImageBitmap> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const scale = Math.max(WIDTH / picture.width, HEIGHT / picture.height);
  const width = picture.width * scale;
  const height = picture.height * scale;
  canvas.getContext('2d')?.drawImage(picture, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
  return createImageBitmap(canvas);
}

interface Size {
  readonly width: number;
  readonly height: number;
}

const HEAD = 256 * 1024;
/** Most segments of a JPEG passed over to reach its size: those of large metadata hold 64 kB each. */
const MAX_SEGMENTS = 512;

/**
 * The size a file declares, read before the browser decodes it: null when it is
 * not found. It is what the file says, and its pixels may say something else.
 */
export async function declaredSize(file: Blob): Promise<Size | null> {
  const head = await bytesOf(file, 0, 32);
  if (head.byteLength < 32) return null;
  if (head.getUint32(0) === 0x89504e47) return { width: head.getUint32(16), height: head.getUint32(20) };
  if (head.getUint16(0) === 0xffd8) return jpegSize(file);
  if (tag(head, 0) === 'RIFF' && tag(head, 8) === 'WEBP') return webpSize(head);
  if (tag(head, 4) === 'ftyp') return isobmffSize(await bytesOf(file, 0, HEAD));
  return null;
}

async function bytesOf(file: Blob, start: number, length: number): Promise<DataView> {
  return new DataView(await file.slice(start, start + length).arrayBuffer());
}

function tag(view: DataView, at: number): string {
  return String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
}

async function jpegSize(file: Blob): Promise<Size | null> {
  let start = 0;
  let view = await bytesOf(file, 0, HEAD);
  let at = 2;
  for (let segment = 0; segment < MAX_SEGMENTS; segment++) {
    if (at + 9 > start + view.byteLength) {
      start = at;
      view = await bytesOf(file, start, HEAD);
      if (view.byteLength < 9) return null;
    }
    const here = at - start;
    if (view.getUint8(here) !== 0xff) return null;
    const marker = view.getUint8(here + 1);
    if (marker === 0xff) {
      at++;
      continue;
    }
    // A frame header: C0 to CF, but for the tables C4 and CC and the reserved C8.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: view.getUint16(here + 7), height: view.getUint16(here + 5) };
    }
    if (marker === 0xda || marker === 0xd9) return null;
    at += 2 + Math.max(2, view.getUint16(here + 2));
  }
  return null;
}

function webpSize(head: DataView): Size | null {
  switch (tag(head, 12)) {
    case 'VP8X':
      return { width: 1 + (head.getUint32(24, true) & 0xffffff), height: 1 + (head.getUint32(26, true) >>> 8) };
    case 'VP8L': {
      const bits = head.getUint32(21, true);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
    }
    case 'VP8 ':
      return { width: head.getUint16(26, true) & 0x3fff, height: head.getUint16(28, true) & 0x3fff };
  }
  return null;
}

/** The largest size among the `ispe` properties: a HEIC of tiles has one for the tiles, one for the whole. */
function isobmffSize(view: DataView): Size | null {
  let largest: Size | null = null;
  for (let at = 4; at + 16 <= view.byteLength; at++) {
    if (view.getUint32(at) !== 0x69737065) continue;
    const size = { width: view.getUint32(at + 8), height: view.getUint32(at + 12) };
    if (!largest || size.width * size.height > largest.width * largest.height) largest = size;
  }
  return largest;
}
