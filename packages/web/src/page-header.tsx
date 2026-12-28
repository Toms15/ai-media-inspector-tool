import type { MouseEvent } from 'react';
import { LoaderCircleIcon } from 'lucide-react';
import { TOOL_NAME, type Language } from '@imprinta/report';
import { keepHeight } from './keep-height.ts';
import { useTexts } from './language.ts';
import { goTo, SECTIONS, usePlace, type SectionName } from './navigation.ts';
import { ThemeMenu } from './theme-menu.tsx';
import { Button } from './ui/button.tsx';
import { TabLink, TabLinks } from './ui/tab-links.tsx';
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
    <header ref={keepHeaderHeight} className="top-0 z-40 border-b bg-background tall:sticky">
      <div className="mx-auto max-w-6xl px-4 pt-1.5 sm:px-6">
        {/* Under 16rem, as on a phone with the text at 200%, the version and the controls share the row under the title. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-1.5 max-[16rem]:contents">
            <h1 className="text-sm font-semibold tracking-tight sm:text-base">{TOOL_NAME}</h1>
            <VersionBadge />
          </div>
          <div className="ml-auto flex shrink-0 gap-2">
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
    <Button variant="outline" size="icon" lang={other} aria-label={otherLanguage} title={otherLanguage} onClick={() => onLanguage(other)}>
      {other.toUpperCase()}
    </Button>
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
    <TabLinks aria-label={menu.name} className="py-1 max-sm:w-full">
      {SECTIONS.map((name) => (
        <TabLink
          key={name}
          href={`#${name}`}
          aria-current={name === section ? 'page' : undefined}
          onClick={(event) => onClick(event, name)}
        >
          {menu.sections[name]}
          {isScanning && name === 'scan' && section !== 'scan' && (
            <>
              <LoaderCircleIcon className="animate-spin" />
              <span className="sr-only"> ({menu.scanning})</span>
            </>
          )}
        </TabLink>
      ))}
    </TabLinks>
  );
}
