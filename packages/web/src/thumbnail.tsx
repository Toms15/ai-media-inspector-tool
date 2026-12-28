import { useEffect, useRef, useState } from 'react';
import { FileIcon } from 'lucide-react';
import type { Dimensions } from '@imprinta/core';
import { mayHaveThumbnail, Thumbnails } from '@imprinta/report';
import type { ListedImage } from './report-images.ts';

/** Of a thumbnail, in pixels: twice its size on the page, for sharp screens. */
const WIDTH = 128;
const HEIGHT = 96;

/** Widest the browser makes a picture before it is cut: turned by EXIF, a long strip would be as many times taller. */
const MAX_RESIZED_WIDTH = 512;

/** How long a row has to stay on screen before it asks, in milliseconds: those that only scroll past do not. */
const SETTLE = 120;

/** The only one, and not one for each Report: the decodes of the Report before may still be running, and count for the limits. */
export const thumbnails = new Thumbnails(decode);

/**
 * The middle of a picture, as large as a thumbnail. The browser decodes the
 * whole of it all the same. It also turns it as its EXIF says: not asked for by
 * name, because the oldest browsers that the page supports do it but do not
 * know the name.
 */
async function decode(file: Blob, { width, height }: Dimensions): Promise<ImageBitmap> {
  const covering = Math.ceil(Math.max(WIDTH, (HEIGHT * width) / height));
  const whole = await createImageBitmap(file, {
    resizeWidth: Math.min(width, covering, MAX_RESIZED_WIDTH),
    resizeQuality: 'medium',
  });
  try {
    const cutWidth = Math.max(1, Math.round(Math.min(whole.width, (whole.height * WIDTH) / HEIGHT)));
    const cutHeight = Math.max(1, Math.round(Math.min(whole.height, (whole.width * HEIGHT) / WIDTH)));
    const left = Math.floor((whole.width - cutWidth) / 2);
    const top = Math.floor((whole.height - cutHeight) / 2);
    return await createImageBitmap(whole, left, top, cutWidth, cutHeight, {
      resizeWidth: WIDTH,
      resizeHeight: HEIGHT,
      resizeQuality: 'medium',
    });
  } finally {
    whole.close();
  }
}

interface ThumbnailProps {
  readonly image: Pick<ListedImage, 'name' | 'open' | 'result'>;
}

/**
 * The picture of an image, only to recognise it: the name beside it says which
 * image it is, so it is not announced. Without a picture, its place shows the
 * format, as the name gives it.
 */
export function Thumbnail({ image: { name, open, result } }: ThumbnailProps) {
  const box = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isMissing, setIsMissing] = useState(!mayHaveThumbnail(result));

  useEffect(() => {
    if (!box.current || isMissing) return;
    let timer = 0;
    let takeBack = () => {};
    const show = (picture: ImageBitmap | null) => {
      if (!picture) setIsMissing(true);
      else if (canvas.current) {
        canvas.current.width = WIDTH;
        canvas.current.height = HEIGHT;
        canvas.current.getContext('2d')?.drawImage(picture, 0, 0);
      }
    };
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      takeBack();
      takeBack = () => {};
      if (!entries.at(-1)?.isIntersecting) {
        // An empty canvas holds no pixels.
        if (canvas.current) canvas.current.width = 0;
        return;
      }
      const kept = thumbnails.kept(open);
      if (kept !== undefined) show(kept);
      else timer = window.setTimeout(() => (takeBack = thumbnails.ask(open, show)), SETTLE);
    });
    observer.observe(box.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      takeBack();
    };
  }, [open, isMissing]);

  return (
    <span ref={box} aria-hidden="true" className="flex h-12 w-16 shrink-0 overflow-hidden rounded-md border bg-muted">
      {isMissing ? (
        <span className="m-auto grid justify-items-center gap-0.5 text-[0.625rem] leading-none font-semibold text-muted-foreground">
          <FileIcon className="size-4" />
          {/* A name is hostile input: only what looks like an extension. */}
          {/\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase()}
        </span>
      ) : (
        <canvas ref={canvas} width={0} height={0} className="size-full" />
      )}
    </span>
  );
}
