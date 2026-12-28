import type { ComponentProps } from 'react';
import { cn } from 'cn';

/*
 * The Item of shadcn/ui (base-nova), with the parts in use, in its variant
 * `muted`. Changed: the title and the description are never cut to a number of
 * lines. The title is the name of a file, which must be read whole, and the
 * description says what a status does not mean.
 */

export function Item({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="item"
      className={cn('group/item flex w-full flex-wrap items-center gap-2.5 rounded-lg border border-transparent bg-muted/50 px-3 py-2.5 text-sm', className)}
      {...props}
    />
  );
}

export function ItemMedia({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="item-media"
      className={cn(
        'flex shrink-0 items-center justify-center gap-2 group-has-data-[slot=item-description]/item:translate-y-0.5 group-has-data-[slot=item-description]/item:self-start',
        className,
      )}
      {...props}
    />
  );
}

export function ItemContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="item-content" className={cn('flex flex-1 flex-col gap-1', className)} {...props} />;
}

export function ItemTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="item-title" className={cn('w-fit text-sm leading-snug font-medium', className)} {...props} />;
}

export function ItemDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      data-slot="item-description"
      className={cn('text-left text-sm leading-normal font-normal text-muted-foreground', className)}
      {...props}
    />
  );
}

export function ItemActions({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="item-actions" className={cn('flex items-center gap-2', className)} {...props} />;
}
