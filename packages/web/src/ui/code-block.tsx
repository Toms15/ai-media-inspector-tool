import type { ComponentProps } from 'react';
import { cn } from 'cn';

/*
 * The Code Block of shadcn/ui (base-nova), with the parts in use, for commands.
 * Changed: a long command always wraps, at any character if need be, so it never
 * scrolls and does not take the focus; there is no copy button of its own, which
 * says nothing when the browser refuses, and speaks only English; the header
 * and its title wrap, so that the title is never cut, for text at 200% on a
 * phone; and the room under the code is the same with a footer, which here is
 * often hidden. Lines, highlighting and actions that float over the code are not
 * in use.
 */

export function CodeBlock({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block"
      className={cn('relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-input text-sm text-foreground dark:bg-input/30', className)}
      {...props}
    />
  );
}

export function CodeBlockHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-header"
      className={cn('flex min-w-0 shrink-0 flex-wrap items-center gap-2 px-3 pt-3 text-muted-foreground', className)}
      {...props}
    />
  );
}

export function CodeBlockTitle({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-title"
      className={cn(
        "min-w-0 font-sans text-sm font-medium text-foreground wrap-anywhere *:[svg]:me-1.5 [&_svg]:pointer-events-none [&_svg]:inline-block [&_svg]:align-middle [&_svg:not([class*='size-'])]:size-3.5",
        className,
      )}
      {...props}
    />
  );
}

export function CodeBlockActions({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="code-block-actions" className={cn('-my-1 ms-auto -me-1.5 flex shrink-0 items-center gap-1', className)} {...props} />;
}

export function CodeBlockContent({ className, children, ...props }: ComponentProps<'pre'>) {
  return (
    <pre
      data-slot="code-block-content"
      dir="ltr"
      className={cn('min-w-0 px-3 pt-2 pb-3 text-start font-mono leading-relaxed wrap-anywhere whitespace-pre-wrap', className)}
      {...props}
    >
      <code data-slot="code-block-code">{children}</code>
    </pre>
  );
}

export function CodeBlockFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="code-block-footer"
      className={cn('flex min-w-0 shrink-0 items-center gap-2 px-3 pb-3 text-muted-foreground', className)}
      {...props}
    />
  );
}
