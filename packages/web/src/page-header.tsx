import { cn } from 'cn';
import { LoaderCircleIcon } from 'lucide-react';
import { TOOL_NAME, type Language } from '@imprinta/report';
import { keepHeight } from './keep-height.ts';
import { rememberLanguage, useTexts } from './language.ts';
import { followLink, isForNewTab, SECTIONS, usePlace } from './navigation.ts';
import { ThemeMenu } from './theme-menu.tsx';
import { FOLDERS, toSite } from './site.ts';
import { buttonVariants } from './ui/button.tsx';
import { TabLink, TabLinks } from './ui/tab-links.tsx';
import { VersionBadge } from './version-badge.tsx';

const keepHeaderHeight = keepHeight('--header-height');

interface PageHeaderProps {
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly isScanning: boolean;
  /** Whether the opening says the name of the tool and its version, which are then not repeated here. */
  readonly isNamedBelow: boolean;
}

/** Always in sight, but in a window so low that it would take too much of it. Under the dialogs. */
export function PageHeader({ language, onLanguage, isScanning, isNamedBelow }: PageHeaderProps) {
  const Name = isNamedBelow ? 'span' : 'h1';
  return (
    <header ref={keepHeaderHeight} className="top-0 z-40 border-b bg-background tall:sticky">
      <div className="mx-auto max-w-6xl px-4 pt-1.5 sm:px-6">
        {/* Under 16rem, as on a phone with the text at 200%, the version and the controls share the row under the title. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* Named below, they only keep their room, unread, so that the menu does not move. */}
          <div className={cn('flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-1.5 max-[16rem]:contents', isNamedBelow && 'invisible')}>
            <Name className="text-sm font-semibold tracking-tight sm:text-base">{TOOL_NAME}</Name>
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

/**
 * With two languages one is enough: it says the one it changes to, in that
 * language. A link, because each language has an address: a search engine finds
 * the other through it, and it works without JavaScript.
 */
function LanguageButton({ language, onLanguage }: Pick<PageHeaderProps, 'language' | 'onLanguage'>) {
  const { otherLanguage } = useTexts().page;
  const { section } = usePlace();
  const other = language === 'it' ? 'en' : 'it';
  return (
    <a
      href={toSite(language) + FOLDERS[other] + (section === 'scan' ? '' : `#${section}`)}
      hrefLang={other}
      lang={other}
      aria-label={otherLanguage}
      title={otherLanguage}
      className={cn(buttonVariants({ variant: 'outline', size: 'icon' }))}
      onClick={(event) => {
        // In a new tab too, where the address alone would go back to the browser's language.
        if (isForNewTab(event)) return rememberLanguage(other);
        event.preventDefault();
        onLanguage(other);
      }}
    >
      {other.toUpperCase()}
    </a>
  );
}

/** Links, because each section has an address. In more rows when the text is large, and never hidden. */
function Menu({ isScanning }: { readonly isScanning: boolean }) {
  const { menu } = useTexts().page;
  const { section } = usePlace();
  return (
    <TabLinks aria-label={menu.name} className="py-1 max-sm:w-full">
      {SECTIONS.map((name) => (
        <TabLink
          key={name}
          href={`#${name}`}
          aria-current={name === section ? 'page' : undefined}
          onClick={(event) => followLink(event, name)}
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
