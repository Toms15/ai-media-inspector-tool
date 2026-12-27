import type { ComponentProps } from 'react';
import { ChevronIcon } from './icons.tsx';

export function NativeSelect(props: Omit<ComponentProps<'select'>, 'className'>) {
  return (
    <div className="relative">
      <select
        className="h-8 cursor-pointer appearance-none rounded-lg border border-input bg-background py-1 pr-8 pl-3 text-sm hover:bg-muted"
        {...props}
      />
      <ChevronIcon className="pointer-events-none absolute top-2 right-2.5 text-muted-foreground" />
    </div>
  );
}
