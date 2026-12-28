import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { useTexts } from './language.ts';
import { chooseTheme, THEMES, useTheme, type Theme } from './theme.ts';
import { CheckIcon, MoonIcon, ScreenIcon, SunIcon } from './ui/icons.tsx';

const ICONS = { system: ScreenIcon, light: SunIcon, dark: MoonIcon } as const;

/**
 * A button with the icon of the present theme, and the menu it opens. The menu
 * is ours: that of Base UI would add a sixth to the page's script, most of it
 * to find a place that here is always the same.
 */
export function ThemeMenu() {
  const { theme: texts } = useTexts().page;
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
    // Not left to the focus: a click on what cannot take it, or on a button in WebKit, gives it to nothing.
    const onPointerDown = ({ target }: PointerEvent) => {
      if (target instanceof Node && !container.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isOpen]);

  const close = () => {
    button.current?.focus();
    setIsOpen(false);
  };
  const choose = (value: Theme) => {
    chooseTheme(value);
    close();
  };
  const onBlur = ({ currentTarget, relatedTarget }: FocusEvent) => {
    // Gone to something else in the page, such as the title of another section.
    if (relatedTarget && !currentTarget.contains(relatedTarget)) setIsOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (key === 'Enter' && event.repeat) {
      // Held down, it would open and choose in turn.
    } else if (!isOpen) {
      if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
      setIsOpen(true);
    } else if (key === 'Tab') {
      // Goes on from the button.
      close();
      return;
    } else if (key === 'Escape') {
      close();
    } else {
      const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitemradio]') ?? [])];
      const present = items.findIndex((item) => item === document.activeElement);
      const next = { ArrowDown: present + 1, ArrowUp: present < 0 ? -1 : present - 1, Home: 0, End: -1 }[key];
      if (next === undefined) return;
      items.at(next % items.length)?.focus();
    }
    event.preventDefault();
  };

  const PresentIcon = ICONS[theme];
  const name = texts.present(texts.names[theme]);
  return (
    // With very large text the menu is aligned with both controls of the header, or it would not fit.
    <div ref={container} onBlur={onBlur} onKeyDown={onKeyDown} className="relative max-[16rem]:static">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={name}
        title={name}
        onClick={() => setIsOpen(!isOpen)}
        className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-input bg-background hover:bg-muted"
      >
        <PresentIcon />
      </button>
      {isOpen && (
        <div
          ref={menu}
          role="menu"
          aria-label={texts.title}
          tabIndex={-1}
          className="absolute top-full right-0 mt-1.5 rounded-lg border border-input bg-popover p-1 text-sm text-popover-foreground shadow-lg outline-none"
        >
          {THEMES.map((value) => {
            const Icon = ICONS[value];
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={value === theme}
                tabIndex={-1}
                onClick={() => choose(value)}
                className="group flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-md px-2 -outline-offset-2 hover:bg-muted focus:bg-muted aria-checked:font-semibold"
              >
                <Icon />
                {texts.names[value]}
                <CheckIcon className="invisible ml-auto group-aria-checked:visible" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
