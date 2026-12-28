import type { ComponentProps } from 'react';
import { cn } from 'cn';

/*
 * The Alert of shadcn/ui (base-nova), in its default variant. Changed: there is
 * less room for the action, which is one small button; a long word cannot widen
 * it; and it has no `role="alert"`. What it says is announced by a live region
 * that is there before it, or takes the focus: with a role of its own it would
 * be read twice.
 */

export function Alert({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert"
      className={cn(
        "group/alert relative grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 rounded-lg border bg-card px-2.5 py-2 text-left text-sm text-card-foreground has-data-[slot=alert-action]:pr-11 has-[>svg]:grid-cols-[auto_minmax(0,1fr)] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="alert-title" className={cn('font-medium group-has-[>svg]/alert:col-start-2', className)} {...props} />;
}

export function AlertDescription({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-description"
      className={cn('text-sm text-balance text-muted-foreground group-has-[>svg]/alert:col-start-2 md:text-pretty', className)}
      {...props}
    />
  );
}

/** Room for one small button. */
export function AlertAction({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="alert-action" className={cn('absolute top-2 right-2', className)} {...props} />;
}
