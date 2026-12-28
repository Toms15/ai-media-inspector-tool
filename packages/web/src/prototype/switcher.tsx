// PROTOTYPE, throwaway: the bar that changes variant. It is not part of any design.
import { useEffect } from 'react';
import { classNames } from '../ui/class-names.ts';
import { ChevronIcon } from '../ui/icons.tsx';
import { useWords } from './words.ts';

/** In the bar. B is out (owner, 2026-12-28), and opens only by its address. */
export const VARIANTS = ['M', 'A', 'C'] as const;
export type Variant = (typeof VARIANTS)[number] | 'B';

/** Where the arrow keys already do something. */
const USES_ARROWS = 'input, textarea, select, [contenteditable], [role=dialog]';

/** In pixels, so that a larger text does not make it cover the page. */
export function Switcher({ variant, onChange }: { readonly variant: Variant; readonly onChange: (variant: Variant) => void }) {
  const words = useWords();
  const step = (by: number) => onChange(VARIANTS[(VARIANTS.findIndex((other) => other === variant) + by + VARIANTS.length) % VARIANTS.length]!);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest(USES_ARROWS)) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const button = 'flex size-[36px] cursor-pointer items-center justify-center rounded-full hover:bg-white/20 focus-visible:outline-white';
  return (
    <div
      className={classNames(
        'fixed left-1/2 z-60 flex -translate-x-1/2 items-center gap-[4px] rounded-full border-2 border-amber-400 bg-black p-[2px] text-[14px] text-white shadow-xl',
        // Over the menu that C has at the bottom of a phone.
        variant === 'C' ? 'bottom-3 max-lg:bottom-17' : 'bottom-3',
      )}
    >
      <button type="button" aria-label={words.previousVariant} className={button} onClick={() => step(-1)}>
        <ChevronIcon className="rotate-90" />
      </button>
      <span role="status" className="min-w-[176px] text-center whitespace-nowrap">
        <b>{variant}</b> · {words.variants[variant]}
      </span>
      <button type="button" aria-label={words.nextVariant} className={button} onClick={() => step(1)}>
        <ChevronIcon className="-rotate-90" />
      </button>
    </div>
  );
}
