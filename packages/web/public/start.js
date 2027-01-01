// What has to be settled before anything is drawn. A classic script, and a file
// of its own: a module runs too late, and the page's policy allows no inline
// script. Each part has its other half in src, with the same names.
{
  const root = document.documentElement;

  let theme = null;
  let language = null;
  try {
    theme = localStorage.getItem('imprinta-theme');
    language = localStorage.getItem('imprinta-language');
  } catch {
    // The browser blocks the storage: the page follows the system and the browser.
  }

  // The language (src/language.ts). Only the main address, in English, sends
  // elsewhere, so there is no loop: to Italian, when it was chosen here or is the
  // browser's. Who has just followed the link to English of the Italian page, in a
  // new tab or before the code ran, has chosen too, and later than what is stored.
  // Not who reloads or goes back: the referrer is still there, but Italian may
  // have been chosen since.
  if (root.lang === 'en') {
    const italian = new URL('it/', location.href);
    const isFollowed = performance.getEntriesByType('navigation')[0]?.type === 'navigate';
    if (document.referrer.startsWith(italian.href) && (language === null || isFollowed)) {
      language = 'en';
      try {
        localStorage.setItem('imprinta-language', language);
      } catch {
        // Blocked or full: the choice holds for this visit.
      }
    }
    language ??= navigator.language;
    if (/^it(?![a-z])/i.test(language)) {
      // Not drawn while the other address loads. This one leaves no step in the history.
      root.hidden = true;
      location.replace(italian.href + location.search + location.hash);
    }
  }

  // The theme (src/theme.ts). For System there is nothing to do.
  if (theme === 'light' || theme === 'dark') {
    root.dataset.theme = theme;
    document.querySelector('meta[name=color-scheme]').content = theme;
  }

  // Some mobile browsers have no folder picker (src/choose-files.tsx).
  if (!('webkitdirectory' in HTMLInputElement.prototype)) root.dataset.noFolders = '';

  // Until the page's code runs (src/app.tsx, page.css). The HTML shows the first
  // section: at the address of another, nothing is drawn until that one is there.
  root.dataset.starting = ['#declare', '#how'].includes(location.hash) ? 'elsewhere' : 'here';
}
