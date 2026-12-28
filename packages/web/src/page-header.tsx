import type { MouseEvent } from 'react';
import { TOOL_NAME, type Language } from '@imprinta/report';
import { keepHeight } from './keep-height.ts';
import { useTexts } from './language.ts';
import { goTo, SECTIONS, usePlace, type SectionName } from './navigation.ts';
import { ThemeMenu } from './theme-menu.tsx';
import { classNames } from './ui/class-names.ts';
import { VersionBadge } from './version-badge.tsx';

const keepHeaderHeight = keepHeight('--header-height');

interface PageHeaderProps {
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly isScanning: boolean;
}

/** Always in sight, but in a window so low that it would take too much of it. Under the dialogs. */
export function PageHeader({ language, onLanguage, isScanning }: PageHeaderProps) {
  return (
    <header ref={keepHeaderHeight} className="relative top-0 z-40 border-b bg-background tall:sticky">
      <div className="mx-auto max-w-6xl px-4 pt-1.5 sm:px-6">
        {/* Under 16rem, as on a phone with the text at 200%, the version and the controls share the row under the title. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-1.5 max-[16rem]:contents">
            <h1 className="text-sm font-semibold tracking-tight sm:text-lg">{TOOL_NAME}</h1>
            <VersionBadge />
          </div>
          <div className="relative ml-auto flex shrink-0 gap-2">
            <ThemeMenu />
            <LanguageButton language={language} onLanguage={onLanguage} />
          </div>
        </div>
        <Menu isScanning={isScanning} />
      </div>
    </header>
  );
}

/** With two languages one button is enough: it says the one it changes to, in that language. */
function LanguageButton({ language, onLanguage }: Pick<PageHeaderProps, 'language' | 'onLanguage'>) {
  const { otherLanguage } = useTexts().page;
  const other = language === 'it' ? 'en' : 'it';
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

/** Links, because each section has an address. In more rows when the text is large, and never hidden. */
function Menu({ isScanning }: { readonly isScanning: boolean }) {
  const { menu } = useTexts().page;
  const { section } = usePlace();
  const onClick = (event: MouseEvent, name: SectionName) => {
    // Left to the browser: a new tab or window.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    goTo(name);
  };
  return (
    <nav aria-label={menu.name} className="flex flex-wrap sm:gap-x-6">
      {SECTIONS.map((name) => (
        <a
          key={name}
          href={`#${name}`}
          aria-current={name === section ? 'page' : undefined}
          onClick={(event) => onClick(event, name)}
          className={classNames(
            '-mb-px flex min-h-10 items-center justify-center border-b-2 border-transparent px-1 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground max-sm:grow sm:px-0 max-[16rem]:min-h-6',
            'aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground',
            // Forced colours would draw the transparent borders too.
            'forced-colors:border-[Canvas] forced-colors:aria-[current=page]:border-[CanvasText]',
          )}
        >
          {menu.sections[name]}
          {isScanning && name === 'scan' && section !== 'scan' && (
            <>
              <span aria-hidden="true" className="ml-1.5 size-2 shrink-0 rounded-full bg-foreground motion-safe:animate-pulse forced-colors:bg-[CanvasText]" />
              <span className="sr-only"> ({menu.scanning})</span>
            </>
          )}
        </a>
      ))}
    </nav>
  );
}
