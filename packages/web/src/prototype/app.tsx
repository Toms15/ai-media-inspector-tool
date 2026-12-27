// PROTOTYPE, throwaway: the page's own App, with the Report in six variants, sample data and the switcher.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { languageOf, TEXTS, TOOL_NAME, type Language } from '@imprinta/report';
import { ChooseFiles } from '../choose-files.tsx';
import { HowItWorks } from '../how-it-works.tsx';
import { TextsContext } from '../language.ts';
import { ReportSection } from '../report-section.tsx';
import { ScanProgress } from '../scan-progress.tsx';
import { classNames } from '../ui/class-names.ts';
import { NativeSelect } from '../ui/native-select.tsx';
import { useFileDrop } from '../use-file-drop.ts';
import { useScan } from '../use-scan.ts';
import type { Listing } from '../files.ts';
import { Button } from '../ui/button.tsx';
import type { VariantProps } from './common.tsx';
import { entriesOf } from './entries.ts';
import { listManyTools, listSample } from './sample.ts';
import { Switcher, VARIANTS, type Variant } from './switcher.tsx';
import { VariantB } from './variant-b.tsx';
import { VariantC } from './variant-c.tsx';
import { VariantD } from './variant-d.tsx';
import { VariantE } from './variant-e.tsx';
import { VariantF } from './variant-f.tsx';
import { useWords } from './words.ts';

const LAYOUTS = { B: VariantB, C: VariantC, D: VariantD, E: VariantE, F: VariantF };

function variantOfUrl(): Variant {
  const asked = new URLSearchParams(location.search).get('variant');
  return VARIANTS.find((variant) => variant === asked) ?? 'F';
}

export function PrototypeApp() {
  const [language, setLanguage] = useState<Language>(() => languageOf(navigator.language));
  const texts = TEXTS[language];
  const { page } = texts;
  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const cancelButton = useRef<HTMLButtonElement>(null);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const focusNext = useCallback((isRunning: boolean) => {
    (isRunning ? cancelButton : reportHeading).current?.focus();
  }, []);
  const { running, report, message, start: startScan, cancel } = useScan(focusNext);

  // The Scan lets go of the files; the previews need them.
  const files = useRef<Listing['files']>([]);
  const start = useCallback(
    (list: (signal: AbortSignal) => Listing | Promise<Listing>) =>
      startScan(async (signal) => {
        const listing = await list(signal);
        files.current = listing.files;
        return listing;
      }),
    [startScan],
  );
  const entries = useMemo(() => entriesOf(report?.images ?? [], files.current), [report?.images]);

  const [variant, setVariant] = useState(variantOfUrl);
  const [hasPreviews, setHasPreviews] = useState(false);
  useEffect(() => {
    const write = () => {
      const url = new URL(location.href);
      url.searchParams.set('variant', variant);
      history.replaceState(history.state, '', url);
    };
    write();
    window.addEventListener('popstate', write);
    return () => window.removeEventListener('popstate', write);
  }, [variant]);
  const isDropping = useFileDrop(running === null, start);

  return (
    <TextsContext value={texts}>
      <div className={classNames('mx-auto grid grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-3 pb-24 sm:px-6', report && 'BCE'.includes(variant) ? 'max-w-[100rem]' : 'max-w-6xl')}>
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-3">
          <h1 className="text-lg font-semibold tracking-tight">{TOOL_NAME}</h1>
          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
            {/* Another Scan, from files dropped over it, closes it. The id stays to the end of a Scan, and so does what is being read. */}
            <HowItWorks key={report?.id} />
            <label className="flex items-center gap-2 text-sm">
              <span className="max-sm:sr-only">{page.language}</span>
              <NativeSelect value={language} onChange={(event) => setLanguage(event.target.value === 'it' ? 'it' : 'en')}>
                <option value="en" lang="en">
                  English
                </option>
                <option value="it" lang="it">
                  Italiano
                </option>
              </NativeSelect>
            </label>
          </div>
        </header>

        <main className={classNames('grid gap-4', !report && 'mx-auto w-full max-w-3xl sm:pt-6')}>
          {/*
            An open dialog hides the rest of the page from screen readers, but for
            what has an explicit `aria-live`. It does so once, when it opens: these
            two containers stay, so what a Scan adds to them is hidden too.
          */}
          <div className="grid gap-4">
            {!report && (
              // Before the buttons, so that it is read before any file is chosen.
              <div className="grid gap-1.5">
                <p>{page.intro}</p>
                <p className="text-sm">{page.privacy}</p>
              </div>
            )}
            {running ? (
              <ScanProgress running={running} onCancel={cancel} cancelButton={cancelButton} />
            ) : (
              <ChooseFiles start={start} isCompact={report !== null} isDropping={isDropping} />
            )}
            {!running && <SampleButtons start={start} previews={variant === 'F' ? { isOn: hasPreviews, onChange: setHasPreviews } : null} />}
            {!report && <p className="text-sm text-muted-foreground">{page.resultLost}</p>}
          </div>
          <p role="status" aria-live="polite" className="min-h-5 text-sm font-medium">
            {message(texts)}
          </p>
          <div className="empty:hidden">
            {report && variant === 'A' && (
              <ReportSection key={report.id} report={report} isRunning={running !== null} heading={reportHeading} />
            )}
            {report && variant !== 'A' && (
              <Layout key={`${report.id}${variant}`} variant={variant} report={report} entries={entries} isRunning={running !== null} heading={reportHeading} hasPreviews={hasPreviews} />
            )}
          </div>
        </main>
        <footer className="grid gap-1.5 border-t pt-4 text-sm text-muted-foreground">
          {report && <p>{page.privacy}</p>}
          <p>
            {/* In a new tab, because leaving this one loses the Report. */}
            <a href="THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener" className="underline underline-offset-3 hover:text-foreground">
              {page.thirdPartyLicences}
            </a>
          </p>
        </footer>
      </div>
      <Switcher variant={variant} onChange={setVariant} />
    </TextsContext>
  );
}

function Layout({ variant, ...props }: VariantProps & { readonly variant: keyof typeof LAYOUTS }) {
  const Chosen = LAYOUTS[variant];
  return <Chosen {...props} />;
}

interface SampleButtonsProps {
  readonly start: (list: () => Promise<Listing>) => Promise<void>;
  /** Null in the variants that always have them, or never. */
  readonly previews: { readonly isOn: boolean; readonly onChange: (isOn: boolean) => void } | null;
}

function SampleButtons({ start, previews }: SampleButtonsProps) {
  const words = useWords();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-500 px-2 py-1 text-xs">
      {words.prototypeOnly}
      <Button size="sm" variant="outline" onClick={() => void start(() => listSample())}>
        {words.loadSample}
      </Button>
      <Button size="sm" variant="outline" onClick={() => void start(() => listSample(2000))}>
        {words.loadMany}
      </Button>
      <Button size="sm" variant="outline" onClick={() => void start(() => listManyTools())}>
        {words.loadManyTools}
      </Button>
      {previews && (
        <Button size="sm" variant="outline" aria-pressed={previews.isOn} onClick={() => previews.onChange(!previews.isOn)}>
          {words.mix.previews(previews.isOn)}
        </Button>
      )}
    </div>
  );
}
