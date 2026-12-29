import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { languageOf, TEXTS, TOOL_NAME, type Language } from '@imprinta/report';
import { ChooseFiles } from './choose-files.tsx';
import { DeclareSection } from './declare-section.tsx';
import { listDropped, type droppedItems } from './files.ts';
import { HowItWorks } from './how-it-works.tsx';
import { TextsContext } from './language.ts';
import { dropDetails, goTo, usePlace } from './navigation.ts';
import { Opening, OpeningTitle } from './opening.tsx';
import { PageHeader } from './page-header.tsx';
import { focusTitle, PageSection } from './page-section.tsx';
import { ProjectLinks } from './project-links.tsx';
import { ReportSection } from './report-section.tsx';
import { ScanNotice } from './scan-notice.tsx';
import { ScanProgress } from './scan-progress.tsx';
import { uncoverFocus } from './uncover-focus.ts';
import { useChosenImage } from './use-chosen-image.ts';
import { useFileDrop } from './use-file-drop.ts';
import { useScan, type ListFiles } from './use-scan.ts';

/** A section with only text, or little else, is no wider than is easy to read. */
const NARROW = 'mx-auto max-w-3xl sm:pt-6';

export function App() {
  const [language, setLanguage] = useState<Language>(() => languageOf(navigator.language));
  const texts = TEXTS[language];
  const { page } = texts;
  const { section } = usePlace();
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.title = `${page.menu.sections[section]} · ${TOOL_NAME}`;
  }, [language, page, section]);

  const cancelButton = useRef<HTMLButtonElement>(null);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const focusNext = useCallback((isRunning: boolean) => {
    (isRunning ? cancelButton : reportHeading).current?.focus();
  }, []);
  const { running, report, message, start, cancel } = useScan(focusNext);
  const isScanning = running !== null;
  /** Until the first Scan starts: from then on there is a Report, and only another one takes its place. */
  const hasOpening = report === null;
  const isOpeningShown = hasOpening && section === 'scan';
  const chosen = useChosenImage();

  const startChosen = useCallback(
    (list: ListFiles) => {
      dropDetails();
      return start(list);
    },
    [start],
  );
  // What is dropped goes to the open section, and "How it works" leaves it to the Scan. A running Scan takes nothing more.
  const isDeclaring = section === 'declare';
  const { takeDropped } = chosen;
  const take = useCallback(
    (items: ReturnType<typeof droppedItems>) => {
      if (isDeclaring) return takeDropped(items);
      dropDetails();
      goTo('scan');
      void start((signal) => listDropped(items, signal));
    },
    [isDeclaring, takeDropped, start],
  );
  const isDropping = useFileDrop(isDeclaring || !isScanning, take);

  /** The last Report that was opened, or whose notice was closed. */
  const [seen, setSeen] = useState(0);
  const isUnseen = report !== null && !isScanning && report.id !== seen;
  if (isUnseen && section === 'scan') setSeen(report.id);

  const seeReport = () => {
    flushSync(() => goTo('scan'));
    reportHeading.current?.focus();
  };
  const closeNotice = () => {
    if (report) setSeen(report.id);
    // The button goes away.
    focusTitle(section);
  };

  return (
    <TextsContext value={texts}>
      <PageHeader language={language} onLanguage={setLanguage} isScanning={isScanning} isNamedBelow={isOpeningShown} />
      <div onFocus={uncoverFocus} className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-8 px-4 pt-4 pb-12 sm:px-6">
        <main>
          <PageSection
            name="scan"
            isTitleHidden
            before={isOpeningShown && <OpeningTitle />}
            className={hasOpening ? `grid gap-4 ${NARROW}` : 'grid gap-4'}
          >
            {/*
              An open dialog hides the rest of the page from screen readers, but for
              what has an explicit `aria-live`. It does so once, when it opens: these
              two containers stay, so what a Scan adds to them is hidden too.
            */}
            <div className="grid gap-4">
              {running ? (
                <ScanProgress running={running} onCancel={cancel} cancelButton={cancelButton} />
              ) : hasOpening ? (
                <Opening start={startChosen} isDropping={isDropping} />
              ) : (
                <ChooseFiles start={startChosen} isDropping={isDropping} />
              )}
            </div>
            <p role="status" aria-live="polite" className="min-h-5 text-sm font-medium">
              {message(texts)}
            </p>
            <div className="empty:hidden">
              {report && (
                // Another Scan has its own: no filter or open group is left from the one before.
                <ReportSection key={report.id} report={report} isRunning={isScanning} heading={reportHeading} />
              )}
            </div>
          </PageSection>
          <PageSection name="declare" className={NARROW}>
            <DeclareSection chosen={chosen} isDropping={isDropping} />
          </PageSection>
          <PageSection name="how" className={NARROW}>
            <HowItWorks />
          </PageSection>
        </main>
        <footer className="grid gap-1.5 border-t pt-4 text-sm text-muted-foreground">
          {(isDeclaring || (report && section === 'scan')) && <p>{page.privacy}</p>}
          {/* The opening has them too. */}
          {!isOpeningShown && (
            <div className="-ml-2.5 flex flex-wrap items-center gap-y-1">
              <ProjectLinks />
            </div>
          )}
          <p>
            {/* In a new tab, because leaving this one loses the Report. */}
            <a href="THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener" className="underline underline-offset-4 hover:text-primary">
              {page.thirdPartyLicences}
            </a>
          </p>
        </footer>
      </div>
      <ScanNotice text={isUnseen && section !== 'scan' ? message(texts) : null} onSeeReport={seeReport} onClose={closeNotice} />
    </TextsContext>
  );
}
