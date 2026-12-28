import type { ComponentProps } from 'react';
import { cn } from 'cn';

/*
 * The look of the Tabs of shadcn/ui (base-nova, variant `line`) on links. Not its
 * component: a tab changes a panel and has no address, while each of these is a
 * place to go to, which the browser's Back leaves. The present one has
 * `aria-current`. In more rows when the text is large.
 */

export function TabLinks({ className, ...props }: ComponentProps<'nav'>) {
  return <nav data-slot="tabs-list" className={cn('flex w-fit flex-wrap items-center gap-1', className)} {...props} />;
}

export function TabLink({ className, ...props }: ComponentProps<'a'>) {
  return (
    <a
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        'aria-[current=page]:text-foreground dark:aria-[current=page]:text-foreground',
        'after:absolute after:inset-x-0 after:bottom-[-6px] after:h-0.5 after:bg-foreground after:opacity-0 after:transition-opacity aria-[current=page]:after:opacity-100 forced-colors:after:bg-[CanvasText]',
        className,
      )}
      {...props}
    />
  );
}
