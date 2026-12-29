import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTexts } from './language.ts';
import { scrollOf, usePlace, type SectionName } from './navigation.ts';

interface PageSectionProps {
  readonly name: SectionName;
  /** Whether its title is only for screen readers: the menu says it too. */
  readonly isTitleHidden?: boolean;
  readonly className?: string;
  /** What comes before its title. */
  readonly before?: ReactNode;
  readonly children: ReactNode;
}

/**
 * A section of the menu. Hidden, it stays as it was, out of the tab order and
 * unread. When it is opened its title takes the focus, since what had it may
 * have gone with the section before, and the page is scrolled as it was left.
 */
export function PageSection({ name, isTitleHidden = false, className, before, children }: PageSectionProps) {
  const { menu } = useTexts().page;
  const isOpen = usePlace().section === name;
  const wasOpen = useRef(isOpen);
  useLayoutEffect(() => {
    if (isOpen && !wasOpen.current) {
      window.scrollTo(0, scrollOf(name));
      focusTitle(name);
    }
    wasOpen.current = isOpen;
  }, [isOpen, name]);

  return (
    <section hidden={!isOpen} aria-labelledby={titleId(name)}>
      <div className={className}>
        {before}
        <h2 id={titleId(name)} tabIndex={-1} className={isTitleHidden ? 'sr-only' : 'mb-2 w-fit text-xl font-semibold tracking-tight'}>
          {menu.sections[name]}
        </h2>
        {children}
      </div>
    </section>
  );
}

/** For who was on something that has gone. The page does not move. */
export function focusTitle(name: SectionName): void {
  document.getElementById(titleId(name))?.focus({ preventScroll: true });
}

/** Not the name alone, or the browser would scroll to it when the address changes. */
function titleId(name: SectionName): string {
  return `title-${name}`;
}
