// PROTOTYPE, throwaway: the open section, kept in the address (#scan, #declare, #how), so that Back works.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';

export const SECTIONS = ['scan', 'declare', 'how'] as const;
export type SectionName = (typeof SECTIONS)[number];

const sectionOfUrl = (): SectionName => SECTIONS.find((name) => location.hash === `#${name}`) ?? 'scan';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useSection(): SectionName {
  const section = useSyncExternalStore(subscribe, sectionOfUrl);

  // Every section goes back to where it was scrolled, and starts from the top.
  const scrolled = useRef<Partial<Record<SectionName, number>>>({});
  const shown = useRef(section);
  useEffect(() => {
    history.scrollRestoration = 'manual';
    const onScroll = () => {
      scrolled.current[shown.current] = scrollY;
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useLayoutEffect(() => {
    if (shown.current === section) return;
    shown.current = section;
    scrollTo(0, scrolled.current[section] ?? 0);
    // The details of an image are over the whole page: Back leaves them too.
    document.querySelector('[role=dialog]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }, [section]);
  return section;
}
