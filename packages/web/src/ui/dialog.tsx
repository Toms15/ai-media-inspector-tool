import type { ComponentProps, ReactNode } from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { useTexts } from '../language.ts';
import { Button } from './button.tsx';
import { CloseIcon } from './icons.tsx';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;

interface DialogContentProps extends Pick<ComponentProps<typeof DialogPrimitive.Popup>, 'finalFocus'> {
  readonly title: string;
  readonly children: ReactNode;
}

/** The content is new each time it opens, so it always starts from the top. */
export function DialogContent({ title, finalFocus, children }: DialogContentProps) {
  const texts = useTexts();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogPrimitive.Popup
        // The start of what is to be read, and not the first button.
        initialFocus={(): HTMLElement | null => document.getElementById(TITLE_ID)}
        finalFocus={finalFocus}
        className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-[52rem] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-xl border bg-popover text-sm text-popover-foreground shadow-lg outline-none"
      >
        <div className="sticky top-0 flex items-center justify-between gap-4 border-b bg-popover px-4 py-3 sm:px-6">
          <DialogPrimitive.Title id={TITLE_ID} tabIndex={-1} className="text-base font-semibold">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Close render={<Button variant="outline" size="sm" />}>
            <CloseIcon />
            {texts.page.close}
          </DialogPrimitive.Close>
        </div>
        <div className="px-4 py-4 sm:px-6">{children}</div>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/** One dialog at most is open. */
const TITLE_ID = 'dialog-title';
