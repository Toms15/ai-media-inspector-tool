import type { ComponentProps } from 'react';
import { cn } from 'cn';
import { Input } from './input.tsx';

/*
 * The Input Group of shadcn/ui (base-nova), with the parts in use: a field with
 * an icon before it. Changed: its border is `control`, as that of Input; and it
 * is not a group for screen readers, since it holds one field, which has a name.
 */

export function InputGroup({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        'relative flex min-h-8 w-full min-w-0 items-center rounded-lg border border-control transition-colors outline-none has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-3 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 dark:bg-input/30',
        className,
      )}
      {...props}
    />
  );
}

/** An icon. It can be pressed to go to the field. */
export function InputGroupAddon({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="input-group-addon"
      className={cn(
        "flex cursor-text items-center justify-center gap-2 py-1.5 pl-2 text-sm font-medium text-muted-foreground select-none [&>svg:not([class*='size-'])]:size-4",
        className,
      )}
      onClick={(event) => event.currentTarget.parentElement?.querySelector('input')?.focus()}
      {...props}
    />
  );
}

export function InputGroupInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <Input
      data-slot="input-group-control"
      className={cn('flex-1 rounded-none border-0 bg-transparent pl-1.5 ring-0 focus-visible:ring-0 dark:bg-transparent', className)}
      {...props}
    />
  );
}
