// PROTOTYPE, throwaway. M, the owner's mix: A's shell, with tabs under the title, here fixed at the top, and C's three steps in A's one column.
import { useLayoutEffect, useRef } from 'react';
import { TOOL_NAME, type Language } from '@imprinta/report';
import { useTexts } from '../language.ts';
import { classNames } from '../ui/class-names.ts';
import { CloseIcon } from '../ui/icons.tsx';
import { Menu, type ShellProps } from './parts.tsx';
import { useWords, VERSION } from './words.ts';
import { Steps } from './variant-c.tsx';

const TAB = classNames(
  '-mb-px flex min-h-10 max-[16rem]:min-h-6 items-center justify-center border-b-2 border-transparent px-1 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground max-sm:grow sm:px-3',
  'aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground',
);

export function VariantM({ section, language, onLanguage, declare, isDropping, hasReport, scan, how, footer, isScanning, notice, onCloseNotice }: ShellProps) {
  const header = useHeaderRoom();
  return (
    <>
      {/* Under the dialogs, which are at 50. Outside the grid, where a sticky item would stay in its own row. */}
      <header ref={header} className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto max-w-6xl px-4 pt-1.5 sm:px-6">
        {/* Under 16rem, a phone with the text at 200%, the version and the controls share the row under the title. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-1.5 max-[16rem]:contents">
            <h1 className="text-sm font-semibold tracking-tight sm:text-lg">{TOOL_NAME}</h1>
            <span className="rounded-md border px-1 text-[0.6875rem]/4.5 text-muted-foreground tabular-nums sm:px-1.5 sm:text-xs/5">{VERSION}</span>
          </div>
          <div className="ml-auto flex shrink-0 gap-2">
            {/* The room of the theme control of #120, not built here. */}
            <span aria-hidden="true" className="size-8" />
            <LanguageSwitch language={language} onLanguage={onLanguage} />
          </div>
        </div>
        {/* In more rows when the text is large, and never hidden. */}
        <Menu section={section} isScanning={isScanning} className="flex flex-wrap sm:-ml-3" entry={TAB} />
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-4 pb-36 sm:px-6">
      <main>
        <div hidden={section !== 'scan'} className={hasReport ? '' : 'mx-auto max-w-3xl sm:pt-6'}>{scan}</div>
        <div hidden={section !== 'declare'} className="mx-auto max-w-3xl sm:pt-6">
          <Steps declare={declare} isDropping={isDropping} />
        </div>
        <div hidden={section !== 'how'} className="mx-auto max-w-3xl sm:pt-6">{how}</div>
      </main>
      <footer className="grid gap-1.5 border-t pt-4 text-sm text-muted-foreground">{footer}</footer>
      </div>
      <Notice text={notice} onClose={onCloseNotice} />
    </>
  );
}

/** What is scrolled to, or takes the focus, stops below the header, as high as it is now: with a large text it takes more rows. */
function useHeaderRoom() {
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => {
      // And 8 pixels, for the outline of what has the focus.
      style.scrollPaddingTop = `${(header.current?.offsetHeight ?? 0) + 8}px`;
    });
    if (header.current) observer.observe(header.current);
    return () => {
      observer.disconnect();
      style.scrollPaddingTop = '';
    };
  }, []);
  return header;
}

/** One click, and no list: it says the language it changes to. */
function LanguageSwitch({ language, onLanguage }: { readonly language: Language; readonly onLanguage: (language: Language) => void }) {
  const other = language === 'it' ? 'en' : 'it';
  const { otherLanguage } = useWords();
  return (
    <button
      type="button"
      lang={other}
      aria-label={otherLanguage}
      title={otherLanguage}
      onClick={() => onLanguage(other)}
      className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-input bg-background text-sm font-medium hover:bg-muted"
    >
      {other.toUpperCase()}
    </button>
  );
}

/** Over the page, so that it is seen wherever it is scrolled and moves nothing under a finger. The region is always there, so that it is announced. */
function Notice({ text, onClose }: { readonly text: string | null; readonly onClose: () => void }) {
  const words = useWords();
  const { page } = useTexts();
  const onSee = () => {
    // Once the section is shown: the link goes away with the notice.
    window.addEventListener('hashchange', () => requestAnimationFrame(() => {
      [...document.querySelectorAll('h2')].find((title) => title.textContent === page.report)?.focus();
    }), { once: true });
  };
  return (
    // Above the bar of the prototype. The real page would have it at the bottom.
    <div className="pointer-events-none fixed inset-x-4 bottom-[64px] z-40 flex justify-center">
      <div role="status">
        {text !== null && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-input bg-popover px-4 py-2 text-sm text-popover-foreground shadow-lg">
            <p className="flex flex-wrap gap-x-3">
              <span>{text}</span>{' '}
              <a href="#scan" onClick={onSee} className="font-medium underline underline-offset-3">{words.seeReport}</a>
            </p>
            <button type="button" aria-label={words.closeNotice} title={words.closeNotice} onClick={onClose} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-muted">
              <CloseIcon />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
