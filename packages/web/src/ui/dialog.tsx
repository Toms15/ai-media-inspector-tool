import type { ComponentProps } from 'react';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { cn } from 'cn';

/*
 * The Dialog of shadcn/ui (base-nova), with the parts in use. Changed: it stays
 * at the top, so that it does not move as its content changes, and scrolls when
 * it is higher than the window; it closes at once, without motion; its padding is
 * that of its parts, and the header stays in sight; the button that closes it is
 * left to who uses it, which has others beside it. The content is kept while it
 * is hidden, with what was entered in it.
 */

export const Dialog = DialogPrimitive.Root;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({ className, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal keepMounted>
      <DialogPrimitive.Backdrop
        data-slot="dialog-overlay"
        className="fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0"
      />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          'fixed top-2 left-1/2 z-50 max-h-[calc(100dvh-1rem)] w-full max-w-[calc(100%-1rem)] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-xl bg-popover text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 forced-colors:border',
          className,
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  );
}

/** Always in sight, but in a window so low that it would take too much of it. */
export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="dialog-header" className={cn('top-0 z-10 border-b bg-popover p-4 tall:sticky', className)} {...props} />;
}

export function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn('text-base leading-none font-medium', className)} {...props} />;
}
