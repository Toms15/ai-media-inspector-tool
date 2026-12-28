import type { ComponentProps } from 'react';
import { cn } from 'cn';

/*
 * The Table of shadcn/ui (base-nova), with the parts in use. Changed: its rows
 * are lower, and have no line and no colour under the mouse, since what can be
 * pressed is each cell; and a long heading wraps, for text at 200% on a phone.
 */

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto">
      <table data-slot="table" className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  );
}

export function TableHeader(props: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" {...props} />;
}

export function TableBody(props: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" {...props} />;
}

export function TableRow(props: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return <th data-slot="table-head" className={cn('h-8 px-2 text-left align-middle font-medium text-foreground', className)} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td data-slot="table-cell" className={cn('p-1 align-middle', className)} {...props} />;
}
