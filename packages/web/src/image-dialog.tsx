import type { KeyboardEvent } from 'react';
import { groupTitle, rowId } from './image-groups.tsx';
import { ImageDetails } from './image-details.tsx';
import { useTexts } from './language.ts';
import { MarkSection } from './mark-form.tsx';
import { usePlace } from './navigation.ts';
import type { ShownGroup } from './report-images.ts';
import { Button } from './ui/button.tsx';
import { Dialog, DialogContent } from './ui/dialog.tsx';
import { ChevronIcon } from './ui/icons.tsx';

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
  // They are over the whole page, but part of the Scan.
  const isShown = usePlace().section === 'scan';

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
          title={page.imageDetails}
          // The row of the image seen last. A click gives a button no focus in WebKit, so it is not left to the browser.
          finalFocus={() => {
            const row = document.getElementById(rowId(image.index));
            // It can be far from the one that opened the details, and the focus alone does not scroll to it.
            row?.scrollIntoView({ block: 'nearest' });
            return row;
          }}
          onKeyDown={onKeyDown}
          contentKey={image.index}
          bar={
            <div className="flex items-center justify-between gap-4">
              <p aria-live="polite" className="min-w-0">
                <span translate="no" className="block truncate font-medium">
                  <bdi>{image.name}</bdi>
                </span>{' '}
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {groupTitle(texts, opened.group)} · {page.partOf(number(position + 1), number(images.length))}
                </span>
              </p>
              <span className="flex shrink-0 gap-2">
                {([[-1, page.previousImage, 'rotate-90'], [1, page.nextImage, '-rotate-90']] as const).map(([step, name, turn]) => (
                  // Not `disabled`, which would drop the focus of whoever reaches the first or last image.
                  <Button key={step} size="sm" variant="outline" aria-label={name} title={name} aria-disabled={!images[position + step]} onClick={() => goBy(step)}>
                    <ChevronIcon className={turn} />
                  </Button>
                ))}
              </span>
            </div>
          }
        >
          <ImageDetails path={image.path} result={image.result} />
          {/* What was found or entered is about one image: it does not follow to another. */}
          {image.markable && <MarkSection key={image.index} image={image} />}
        </DialogContent>
      )}
    </Dialog>
  );
}
