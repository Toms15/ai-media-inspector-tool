import type { ComponentProps } from 'react';
import { Progress as ProgressPrimitive } from '@base-ui/react/progress';

/** Without a value, the bar says that how long it takes is not known. */
export function Progress(props: Pick<ComponentProps<typeof ProgressPrimitive.Root>, 'value' | 'max' | 'aria-labelledby'>) {
  return (
    <ProgressPrimitive.Root {...props}>
      <ProgressPrimitive.Track className="h-2 overflow-hidden rounded-full border border-input bg-muted">
        <ProgressPrimitive.Indicator className="h-full bg-primary forced-colors:bg-[Highlight] data-indeterminate:w-full data-indeterminate:opacity-40 motion-safe:data-indeterminate:animate-pulse" />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  );
}
