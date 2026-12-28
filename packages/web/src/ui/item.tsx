import type { ComponentProps } from 'react';
import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/*
 * The Item of shadcn/ui (base-nova), with the parts and variants in use.
 * Changed: the title and the description are never cut to a number of lines. The
 * title is the name of a file, which must be read whole, and the description
 * says what a status does not mean. An Item can be a button too, as the
 * registry's can be a link, so its parts are all `span`. The media stands at the
 * top without asking whether there is a description, as there always is.
 */

const itemVariants = cva(
  'flex w-full flex-wrap items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors duration-100 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [button]:not-aria-disabled:hover:bg-muted',
  {
    variants: {
      variant: {
        default: 'border-transparent',
        outline: 'border-border',
        muted: 'border-transparent bg-muted/50',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Item({ className, variant, render, ...props }: useRender.ComponentProps<'div'> & VariantProps<typeof itemVariants>) {
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>({ className: cn(itemVariants({ variant }), className) }, props),
    render,
    state: { slot: 'item' },
  });
}

export function ItemMedia({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="item-media"
      className={cn('flex shrink-0 translate-y-0.5 items-center justify-center gap-2 self-start', className)}
      {...props}
    />
  );
}

export function ItemContent({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="item-content" className={cn('flex flex-1 flex-col gap-1', className)} {...props} />;
}

export function ItemTitle({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="item-title" className={cn('block w-fit text-sm leading-snug font-medium', className)} {...props} />;
}

export function ItemDescription({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="item-description"
      className={cn('block text-left text-sm leading-normal font-normal text-muted-foreground', className)}
      {...props}
    />
  );
}

export function ItemActions({ className, ...props }: ComponentProps<'span'>) {
  return <span data-slot="item-actions" className={cn('flex items-center gap-2', className)} {...props} />;
}
