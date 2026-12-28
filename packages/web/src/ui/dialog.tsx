import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { useTexts } from '../language.ts';
import { Button } from './button.tsx';
import { classNames } from './class-names.ts';
import { CloseIcon } from './icons.tsx';

export const Dialog = DialogPrimitive.Root;

interface DialogContentProps extends Pick<ComponentProps<typeof DialogPrimitive.Popup>, 'finalFocus' | 'onKeyDown'> {
  readonly title: string;
  /** Under the title, and always in sight. With it the dialog does not move as its content changes. */
  readonly bar?: ReactNode;
  /** Which content it shows: another one is read from its start. */
  readonly contentKey?: number;
  readonly children: ReactNode;
}

/**
 * The content is new each time it opens, so it always starts from the top. Who
 * uses it takes the content away as it closes: closed with its content, it is
 * only hidden, and keeps what was entered.
 */
export function DialogContent({ title, bar, contentKey, finalFocus, onKeyDown, children }: DialogContentProps) {
  const texts = useTexts();
  const popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (popup.current) popup.current.scrollTop = 0;
  }, [contentKey]);
  return (
    <DialogPrimitive.Portal keepMounted>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogPrimitive.Popup
        ref={popup}
        // The start of what is to be read, and not the first button.
        initialFocus={(): HTMLElement | null => document.getElementById(TITLE_ID)}
        finalFocus={finalFocus}
        onKeyDown={onKeyDown}
        className={classNames(
          'fixed left-1/2 z-50 max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[52rem] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-xl border bg-popover text-sm text-popover-foreground shadow-lg outline-none',
          bar ? 'top-2' : 'top-1/2 -translate-y-1/2',
        )}
      >
        <div className="sticky top-0 grid grid-cols-[minmax(0,1fr)] gap-2 border-b bg-popover px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <DialogPrimitive.Title id={TITLE_ID} tabIndex={-1} className="text-base font-semibold">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close render={<Button variant="outline" size="sm" />}>
              <CloseIcon />
              {texts.page.close}
            </DialogPrimitive.Close>
          </div>
          {bar}
        </div>
        <div className="px-4 py-4 sm:px-6">{children}</div>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/** One dialog at most is open. */
const TITLE_ID = 'dialog-title';
