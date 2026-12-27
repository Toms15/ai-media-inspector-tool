import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { languageOf, TEXTS, type Language } from '@ai-media-inspector/report';
import { ChooseFiles } from './choose-files.tsx';
import { HowItWorks } from './how-it-works.tsx';
import { TextsContext } from './language.ts';
import { ReportSection } from './report-section.tsx';
import { ScanProgress } from './scan-progress.tsx';
import { classNames } from './ui/class-names.ts';
import { NativeSelect } from './ui/native-select.tsx';
import { useFileDrop } from './use-file-drop.ts';
import { useScan } from './use-scan.ts';

export function App() {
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
  const { running, report, message, start, cancel } = useScan(focusNext);
  const isDropping = useFileDrop(running === null, start);

  return (
    <TextsContext value={texts}>
      <div className="mx-auto grid max-w-6xl gap-4 px-4 pt-3 pb-12 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b pb-3">
          <h1 className="text-lg font-semibold tracking-tight">AI Media Inspector</h1>
          <div className="flex items-center gap-2 max-sm:-ml-3 max-sm:w-[calc(100%+0.75rem)] max-sm:justify-between">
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
            {!report && <p className="text-sm text-muted-foreground">{page.resultLost}</p>}
          </div>
          <p role="status" aria-live="polite" className="min-h-5 text-sm font-medium">
            {message(texts)}
          </p>
          <div className="empty:hidden">
            {report && (
              // Another Scan has its own: no filter, page or open details are left from the one before.
              <ReportSection key={report.id} report={report} isRunning={running !== null} heading={reportHeading} />
            )}
          </div>
        </main>
        {report && <footer className="border-t pt-4 text-sm text-muted-foreground">{page.privacy}</footer>}
      </div>
    </TextsContext>
  );
}
