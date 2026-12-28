import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/*
 * The Field of shadcn/ui (base-nova), and its Label, with the parts in use.
 * Changed for screen readers: a Field is not a group, since it holds one control
 * with its label; and an error is not an alert, since it describes its control,
 * which takes the focus: it would be read twice.
 */

export function FieldGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-group" className={cn('flex w-full flex-col gap-5', className)} {...props} />;
}

export function FieldSet({ className, ...props }: ComponentProps<'fieldset'>) {
  return <fieldset data-slot="field-set" className={cn('flex min-w-0 flex-col gap-3', className)} {...props} />;
}

export function FieldLegend({ className, ...props }: ComponentProps<'legend'>) {
  return <legend data-slot="field-legend" className={cn('mb-1.5 text-sm font-medium', className)} {...props} />;
}

const fieldVariants = cva('flex w-full gap-2 data-[invalid=true]:text-destructive', {
  variants: {
    orientation: {
      vertical: 'flex-col *:w-full',
      horizontal: 'flex-row items-center',
    },
  },
  defaultVariants: { orientation: 'vertical' },
});

export function Field({ className, orientation, ...props }: ComponentProps<'div'> & VariantProps<typeof fieldVariants>) {
  return <div data-slot="field" className={cn(fieldVariants({ orientation }), className)} {...props} />;
}

/** Around a Field, it is a card that can be chosen by any part of it. */
export function FieldLabel({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      data-slot="field-label"
      className={cn(
        'flex w-fit items-center gap-2 text-sm leading-snug font-medium select-none has-data-checked:border-primary/30 has-data-checked:bg-primary/5 has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col has-[>[data-slot=field]]:rounded-lg has-[>[data-slot=field]]:border has-[>[data-slot=field]]:hover:bg-muted/50 has-[>[data-slot=field]]:has-[:focus-visible]:border-ring has-[>[data-slot=field]]:has-[:focus-visible]:ring-3 has-[>[data-slot=field]]:has-[:focus-visible]:ring-ring/50 *:data-[slot=field]:p-2.5 dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10',
        className,
      )}
      {...props}
    />
  );
}

export function FieldTitle({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-label" className={cn('flex w-fit items-center gap-2 text-sm font-medium', className)} {...props} />;
}

export function FieldError({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-error" className={cn('text-sm font-normal text-destructive', className)} {...props} />;
}
