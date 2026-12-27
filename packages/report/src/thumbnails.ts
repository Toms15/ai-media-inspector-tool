import { readDimensions, type DetectionResult, type Dimensions } from '@imprinta/core';

/*
 * When the page may let the browser decode an image, to make a thumbnail of it.
 * Why, and what these limits do not cover: ADR 0004.
 */

/** Most pixels of one picture, and of all those being decoded: 200 MB at 4 bytes each, though some files need more. Photos of 48 megapixels pass. */
const MAX_PIXELS = 50_000_000;
const MAX_DECODES = 3;
const MAX_FILE_LENGTH = 100_000_000;
/** Most times one side may be the other. */
const MAX_RATIO = 10;
/** Most files whose thumbnail, or the lack of it, is kept. */
const MAX_KEPT = 200;

/** Opens a file. It also stands for the file: the same function is the same file. */
export type OpenFile = () => Blob | Promise<Blob>;

/** Whether the core has read a file of a supported format without error. No other one is ever decoded. */
export function mayHaveThumbnail({ status, error }: DetectionResult): boolean {
  return status !== 'unsupported' && error === null;
}

interface Request<Picture> {
  readonly open: OpenFile;
  /** Null once the request was taken back. */
  onDone: ((picture: Picture | null) => void) | null;
  isStarted: boolean;
}

/**
 * Makes thumbnails within the limits, in the order they are asked for, and
 * keeps those used last. `decode` is called only after the dimensions the file
 * declares were read and are within the limits, and may fail. There must be only
 * one of these on a page, since the limits are on what it has asked for.
 */
export class Thumbnails<Picture extends { close(): void }> {
  readonly #decode: (file: Blob, dimensions: Dimensions) => Promise<Picture>;
  /** From the least to the most recently used. Null when there is no picture to show. */
  readonly #kept = new Map<OpenFile, Picture | null>();
  readonly #requests = new Map<OpenFile, Request<Picture>>();
  /** Those that wait for others to free the pixels they need. */
  #waiting: (() => void)[] = [];
  #started = 0;
  #pixels = 0;

  constructor(decode: (file: Blob, dimensions: Dimensions) => Promise<Picture>) {
    this.#decode = decode;
  }

  /** What is kept of a file, to be used at once and never held or closed: null when it has no picture, undefined when it was not asked for or is gone. */
  kept(open: OpenFile): Picture | null | undefined {
    const picture = this.#kept.get(open);
    if (picture !== undefined) this.#keep(open, picture);
    return picture;
  }

  /**
   * Asks for the picture of a file that is not kept. `onDone` gets it as from
   * `kept`. Gives what takes the request back; another one for the same file
   * takes its place.
   */
  ask(open: OpenFile, onDone: (picture: Picture | null) => void): () => void {
    const request = this.#requests.get(open) ?? { open, onDone, isStarted: false };
    request.onDone = onDone;
    this.#requests.set(open, request);
    this.#startNext();
    return () => {
      if (request.onDone !== onDone) return;
      request.onDone = null;
      if (!request.isStarted) this.#requests.delete(open);
    };
  }

  /**
   * Forgets every request and frees every picture, also those still to come.
   * A decode cannot be stopped: until it ends, it counts for the limits.
   */
  clear(): void {
    for (const request of this.#requests.values()) request.onDone = null;
    this.#requests.clear();
    for (const picture of this.#kept.values()) picture?.close();
    this.#kept.clear();
  }

  #startNext(): void {
    for (const request of this.#requests.values()) {
      if (this.#started === MAX_DECODES) return;
      if (request.isStarted) continue;
      request.isStarted = true;
      this.#started++;
      void this.#run(request);
    }
  }

  async #run(request: Request<Picture>): Promise<void> {
    // Whatever goes wrong with a file, there is no picture of it.
    const picture = await this.#make(request).catch(() => null);
    this.#started--;
    if (this.#requests.get(request.open) !== request) {
      picture?.close(); // It was forgotten.
    } else {
      this.#requests.delete(request.open);
      // One that was only taken back is kept, for who scrolls back.
      if (picture !== undefined) {
        this.#keep(request.open, picture);
        request.onDone?.(picture);
      }
    }
    this.#startNext();
  }

  /** The picture, null when there is none to show, or undefined when it was taken back in time. */
  async #make(request: Request<Picture>): Promise<Picture | null | undefined> {
    const file = await request.open();
    if (file.size > MAX_FILE_LENGTH) return null;
    const dimensions = await readDimensions(file);
    if (!dimensions) return null;
    const { width, height } = dimensions;
    const pixels = width * height;
    if (pixels > MAX_PIXELS || Math.max(width, height) > MAX_RATIO * Math.min(width, height)) return null;

    while (this.#pixels + pixels > MAX_PIXELS) await new Promise<void>((resolve) => this.#waiting.push(resolve));
    if (!request.onDone) return undefined;

    this.#pixels += pixels;
    try {
      return await this.#decode(file, dimensions);
    } finally {
      this.#pixels -= pixels;
      const waiting = this.#waiting;
      this.#waiting = [];
      for (const goOn of waiting) goOn();
    }
  }

  #keep(open: OpenFile, picture: Picture | null): void {
    this.#kept.delete(open);
    this.#kept.set(open, picture);
    if (this.#kept.size <= MAX_KEPT) return;
    for (const [oldest, old] of this.#kept) {
      this.#kept.delete(oldest);
      old?.close();
      return;
    }
  }
}
