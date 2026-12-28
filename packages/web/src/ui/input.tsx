import type { ComponentProps } from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from 'cn';

/*
 * The Input of shadcn/ui (base-nova). Changed: its border is `control`, dark
 * enough for WCAG 2.1 AA; and with an error it keeps the ring of the focus,
 * where the registry's looks the same with and without it. What is for files or
 * disabled is not in use.
 */

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-control bg-transparent px-2.5 py-1 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 focus-visible:aria-invalid:ring-ring/50 dark:aria-invalid:ring-destructive/40 dark:focus-visible:aria-invalid:ring-ring/50',
        className,
      )}
      {...props}
    />
  );
}
