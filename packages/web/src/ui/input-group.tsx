import type { ComponentProps } from 'react';
import { cn } from 'cn';
import { Button } from './button.tsx';
import { Input } from './input.tsx';

/*
 * The Input Group of shadcn/ui (base-nova), with the parts in use: a field with
 * an icon before it, or a text with a button after it. Changed: its border is
 * `control`, as that of Input; it is not a group for screen readers, since it
 * holds one field or button, which has a name; and its text can be selected, and
 * wraps, since it is a command that must be read whole.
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

interface InputGroupAddonProps extends ComponentProps<'div'> {
  readonly align?: 'inline-start' | 'inline-end';
}

/** An icon, a text or a button. Where there is a field, an icon can be pressed to go to it. */
export function InputGroupAddon({ className, align = 'inline-start', ...props }: InputGroupAddonProps) {
  return (
    <div
      data-slot="input-group-addon"
      className={cn(
        "flex cursor-text items-center justify-center gap-2 py-1.5 text-sm font-medium text-muted-foreground select-none [&>svg:not([class*='size-'])]:size-4",
        align === 'inline-start' ? 'pl-2' : 'pr-2 has-[>button]:mr-[-0.3rem]',
        className,
      )}
      onClick={(event) => event.currentTarget.parentElement?.querySelector('input')?.focus()}
      {...props}
    />
  );
}

/** Higher than the registry's, to be pressed on a phone. */
export function InputGroupButton({ className, ...props }: ComponentProps<typeof Button>) {
  return <Button variant="ghost" size="sm" className={cn('shadow-none', className)} {...props} />;
}

export function InputGroupText({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('min-w-0 text-sm wrap-anywhere text-muted-foreground select-text', className)} {...props} />;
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
