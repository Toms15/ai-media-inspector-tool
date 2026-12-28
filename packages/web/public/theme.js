// The theme that was chosen, before anything is drawn. A classic script, and a
// file of its own: a module runs too late, and the page's policy allows no
// inline script. For System it does nothing. The rest is in src/theme.ts, which
// has the same key and does the same when the choice changes.
try {
  const stored = localStorage.getItem('imprinta-theme');
  if (stored === 'light' || stored === 'dark') {
    document.documentElement.dataset.theme = stored;
    document.querySelector('meta[name=color-scheme]').content = stored;
  }
} catch {
  // The browser blocks the storage: the page follows the system.
}
