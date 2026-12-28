// PROTOTYPE, throwaway: the open section, kept in the address (#scan, #declare, #how), so that Back works.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';

export const SECTIONS = ['scan', 'declare', 'how'] as const;
export type SectionName = (typeof SECTIONS)[number];

const sectionOfUrl = (): SectionName => SECTIONS.find((name) => location.hash === `#${name}`) ?? 'scan';

/** Whether the entry of the history is that of the details of an image, over the Report. */
const isDetailsEntry = () => (history.state as { details?: boolean } | null)?.details === true;
const dialog = () => document.querySelector('[role=dialog]');
const closeDialog = () => dialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

/**
 * Back closes the details of an image and stays on the Report: they have an
 * entry of the history of their own, with the same address. Seen from outside,
 * to leave the page's own components as they are. The real page would do it
 * where it opens them.
 */
function useDetailsHistory() {
  useEffect(() => {
    let wasOpen = false;
    const observer = new MutationObserver(() => {
      const isOpen = dialog() !== null;
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      if (isOpen) history.pushState({ details: true }, '');
      // Closed by its button: its entry goes too.
      else if (isDetailsEntry()) history.back();
    });
    const onPopState = () => {
      if (!isDetailsEntry()) closeDialog();
      // Forward, to details that are no longer there.
      else if (!dialog()) history.back();
    };
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', onPopState);
    return () => {
      observer.disconnect();
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useSection(): SectionName {
  const section = useSyncExternalStore(subscribe, sectionOfUrl);
  useDetailsHistory();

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
    // The details of an image are over the whole page, also over another section.
    closeDialog();
  }, [section]);
  return section;
}
