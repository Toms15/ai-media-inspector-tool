import type { ComponentProps } from 'react';
import { classNames } from './class-names.ts';

const VARIANTS = {
  default: 'border-transparent bg-primary text-primary-foreground hover:bg-primary/85',
  outline: 'border-input bg-background hover:bg-muted',
  ghost: 'border-transparent hover:bg-muted',
} as const;

const SIZES = {
  default: 'min-h-10 px-4',
  sm: 'min-h-8 px-3',
} as const;

interface ButtonProps extends ComponentProps<'button'> {
  readonly variant?: keyof typeof VARIANTS;
  readonly size?: keyof typeof SIZES;
}

/** A button that `aria-disabled` turns off, and not `disabled`, keeps the focus of whoever is on it. */
export function Button({ variant = 'default', size = 'default', className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={classNames(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border py-1 text-sm font-medium transition-colors',
        'aria-disabled:cursor-default aria-disabled:border-dashed aria-disabled:border-input aria-disabled:bg-transparent aria-disabled:text-muted-foreground',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
