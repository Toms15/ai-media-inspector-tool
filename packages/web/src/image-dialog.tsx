import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from 'lucide-react';
import { groupTitle, rowId } from './image-groups.tsx';
import { ImageDetails } from './image-details.tsx';
import { keepHeight } from './keep-height.ts';
import { useTexts } from './language.ts';
import { MarkSection } from './mark-form.tsx';
import { usePlace } from './navigation.ts';
import type { ShownGroup } from './report-images.ts';
import { Button } from './ui/button.tsx';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from './ui/dialog.tsx';
import { uncoverFocus } from './uncover-focus.ts';

const keepHeaderHeight = keepHeight('--dialog-header-height', undefined, (header) => header.parentElement ?? header);

interface ImageDialogProps {
  /** The group whose images it goes through, and the place in it of the one shown. Null when it is closed. */
  readonly opened: { readonly group: ShownGroup; readonly position: number } | null;
  readonly onGoTo: (position: number) => void;
  readonly onClose: () => void;
}

/** Why an image has its status, and the way to those beside it in its group. */
export function ImageDialog({ opened, onGoTo, onClose }: ImageDialogProps) {
  const texts = useTexts();
  const { number, page } = texts;
  const { images } = opened?.group ?? { images: [] };
  const position = opened?.position ?? 0;
  const image = images[position];
  const popup = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // They are over the whole page, but part of the Scan.
  const isShown = usePlace().section === 'scan';

  // Another image is read from its start.
  const shown = image?.index;
  useLayoutEffect(() => {
    if (popup.current) popup.current.scrollTop = 0;
  }, [shown]);

  const goBy = (step: number) => {
    if (images[position + step]) onGoTo(position + step);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // There the arrows move the cursor or the choice, and another image would discard what was entered.
    if (event.target instanceof Element && event.target.closest('form')) return;
    if (event.key === 'ArrowLeft') goBy(-1);
    else if (event.key === 'ArrowRight') goBy(1);
  };

  return (
    <Dialog open={image !== undefined && isShown} onOpenChange={(isOpen) => !isOpen && onClose()}>
      {opened && image && (
        <DialogContent
          ref={popup}
          // The start of what is to be read, and not the first button.
          initialFocus={title}
          // The row of the image seen last. A click gives a button no focus in WebKit, so it is not left to the browser.
          finalFocus={() => {
            const row = document.getElementById(rowId(image.index));
            // It can be far from the one that opened the details, and the focus alone does not scroll to it.
            row?.scrollIntoView({ block: 'nearest' });
            return row;
          }}
          onKeyDown={onKeyDown}
          className="sm:max-w-3xl"
        >
          <DialogHeader ref={keepHeaderHeight} className="flex flex-wrap items-start justify-end gap-x-4 gap-y-2">
            <div className="grid min-w-0 flex-1 basis-32 grid-cols-[minmax(0,1fr)] gap-2">
              <DialogTitle ref={title} tabIndex={-1} className="outline-none">
                {page.imageDetails}
              </DialogTitle>
              <p aria-live="polite">
                <span translate="no" className="block truncate font-medium">
                  <bdi>{image.name}</bdi>
                </span>{' '}
                <span className="block text-muted-foreground tabular-nums">
                  {groupTitle(texts, opened.group)} · {page.partOf(number(position + 1), number(images.length))}
                </span>
              </p>
            </div>
            <div className="-mt-1.5 -mr-1.5 flex shrink-0 gap-1">
              {([[-1, page.previousImage, ChevronLeftIcon], [1, page.nextImage, ChevronRightIcon]] as const).map(([step, name, Icon]) => (
                <Button key={step} size="icon-sm" variant="ghost" aria-label={name} title={name} disabled={!images[position + step]} onClick={() => goBy(step)}>
                  <Icon />
                </Button>
              ))}
              <DialogClose render={<Button size="icon-sm" variant="ghost" aria-label={page.close} title={page.close} />}>
                <XIcon />
              </DialogClose>
            </div>
          </DialogHeader>
          <div onFocus={uncoverFocus} className="p-4">
            <ImageDetails path={image.path} result={image.result} />
            {/* What was found or entered is about one image: it does not follow to another. */}
            {image.markable && <MarkSection key={image.index} image={image} />}
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
