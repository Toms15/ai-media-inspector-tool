import { Progress as ProgressPrimitive } from '@base-ui/react/progress';
import { cn } from 'cn';

/*
 * The Progress of shadcn/ui (base-nova), with the parts in use. Changed: without
 * a value, when how long it takes is not known, the bar is full and pulses,
 * where the registry's is empty; and forced colours show it.
 */

export function Progress({ className, children, ...props }: ProgressPrimitive.Root.Props) {
  return (
    <ProgressPrimitive.Root data-slot="progress" className={cn('flex flex-wrap gap-3', className)} {...props}>
      {children}
      <ProgressPrimitive.Track
        data-slot="progress-track"
        className="relative flex h-1 w-full items-center overflow-x-hidden rounded-full bg-muted forced-colors:outline"
      >
        <ProgressPrimitive.Indicator
          data-slot="progress-indicator"
          className="h-full bg-primary transition-all data-indeterminate:w-full data-indeterminate:animate-pulse forced-colors:bg-[Highlight]"
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  );
}

/** Names the bar. */
export function ProgressLabel({ className, ...props }: ProgressPrimitive.Label.Props) {
  return <ProgressPrimitive.Label data-slot="progress-label" className={cn('text-sm font-medium', className)} {...props} />;
}
