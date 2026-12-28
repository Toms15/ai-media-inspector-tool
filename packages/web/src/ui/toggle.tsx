import { Toggle as TogglePrimitive } from '@base-ui/react/toggle';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/*
 * The Toggle of shadcn/ui (base-nova), with the variants in use, in its small
 * size. Changed: a pressed one has a dark border too, since the background alone
 * is too faint, and forced colours show it; and a long text wraps, for text at 200% on a phone.
 */

const toggleVariants = cva(
  'inline-flex min-h-7 max-w-full min-w-7 items-center justify-center gap-1.5 rounded-[min(var(--radius-md),12px)] border px-2.5 py-0.5 text-left text-[0.8rem] font-medium transition-all outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-foreground aria-pressed:bg-muted forced-colors:aria-pressed:forced-color-adjust-none forced-colors:aria-pressed:bg-[Highlight] forced-colors:aria-pressed:text-[HighlightText]',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-transparent',
        outline: 'border-input bg-transparent',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Toggle({ className, variant, ...props }: TogglePrimitive.Props<string> & VariantProps<typeof toggleVariants>) {
  return <TogglePrimitive data-slot="toggle" className={cn(toggleVariants({ variant }), className)} {...props} />;
}
