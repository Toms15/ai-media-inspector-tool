import { useSyncExternalStore } from 'react';

/** What a person can choose, in the order of the menu. With `system` the page is light or dark as the system is. */
export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** Named after the tool, because the other pages of the same site share the storage. */
const KEY = 'imprinta-theme';

/*
 * The theme is an attribute of the root, which page.css reads: `data-theme`, not
 * there for `system`. public/theme.js has set it before this runs.
 */

const root = document.documentElement;
const listeners = new Set<() => void>();

// Chosen in another tab. The key is null when all of the storage is cleared.
window.addEventListener('storage', ({ key, newValue }) => {
  if (key === KEY || key === null) apply(themeOf(newValue));
});
// Kept by the browser and shown again by Back: it may have missed that.
window.addEventListener('pageshow', ({ persisted }) => {
  if (!persisted) return;
  try {
    apply(themeOf(localStorage.getItem(KEY)));
  } catch {
    // Blocked: it stays as it was.
  }
});

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => themeOf(root.dataset.theme));
}

/** Only the choice is stored, and nothing for `system`. */
export function chooseTheme(theme: Theme): void {
  apply(theme);
  try {
    if (theme === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Blocked or full: the choice holds until the page is closed.
  }
}

function apply(theme: Theme): void {
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name=color-scheme]');
  if (meta) meta.content = theme === 'system' ? 'light dark' : theme;
  for (const listener of listeners) listener();
}

/** Anything else that is stored counts as no choice. */
function themeOf(value: string | null | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? 'system';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
