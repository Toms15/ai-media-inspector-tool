// PROTOTYPE, throwaway: the page's own App, with a menu, two more sections and the switcher. The Scan and the declaration are kept here, above the variants.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOOL_NAME, type Language } from '@imprinta/report';
import { ChooseFiles } from '../choose-files.tsx';
import { TextsContext } from '../language.ts';
import { ReportSection } from '../report-section.tsx';
import { ScanProgress } from '../scan-progress.tsx';
import { useFileDrop } from '../use-file-drop.ts';
import { useScan } from '../use-scan.ts';
import { Points } from './parts.tsx';
import { Switcher, VARIANTS, type Variant } from './switcher.tsx';
import { useDeclare } from './use-declare.ts';
import { useSection } from './use-section.ts';
import { VariantM } from './variant-m.tsx';
import { VariantA } from './variant-a.tsx';
import { VariantB } from './variant-b.tsx';
import { VariantC } from './variant-c.tsx';
import { PAGE_TEXTS, WORDS, WordsContext } from './words.ts';

const SHELLS = { M: VariantM, A: VariantA, B: VariantB, C: VariantC };

function variantOfUrl(): Variant {
  const asked = new URLSearchParams(location.search).get('variant');
  return asked === 'B' ? asked : (VARIANTS.find((variant) => variant === asked) ?? 'M');
}

export function PrototypeApp() {
  const [language, setLanguage] = useState<Language>('it');
  const texts = PAGE_TEXTS[language];
  const words = WORDS[language];
  const { page } = texts;
  const section = useSection();
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.title = `${words.sections[section]} · ${TOOL_NAME}`;
  }, [language, section, words]);

  const cancelButton = useRef<HTMLButtonElement>(null);
  const reportHeading = useRef<HTMLHeadingElement>(null);
  const focusNext = useCallback((isRunning: boolean) => {
    (isRunning ? cancelButton : reportHeading).current?.focus();
  }, []);
  const { running, report, message, start, cancel } = useScan(focusNext);
  const declare = useDeclare();

  // Whether the last Scan ended while another section was open, and its Report was not seen yet.
  const isScanning = running !== null;
  const [isUnseen, setIsUnseen] = useState(false);
  const wasScanning = useRef(false);
  useEffect(() => {
    if (section === 'scan' || isScanning) setIsUnseen(false);
    else if (wasScanning.current) setIsUnseen(true);
    wasScanning.current = isScanning;
  }, [section, isScanning]);

  // What is dropped goes to the open section. "How it works" takes nothing.
  const isTaking = section === 'scan' ? running === null : section === 'declare';
  const isDropping = useFileDrop(isTaking, section === 'declare' ? declare.pick : start);

  const [variant, setVariant] = useState(variantOfUrl);
  useEffect(() => {
    // Back goes through the sections, and an older address must not bring back another variant.
    const write = () => {
      const url = new URL(location.href);
      if (url.searchParams.get('variant') === variant) return;
      url.searchParams.set('variant', variant);
      history.replaceState(history.state, '', url);
    };
    write();
    window.addEventListener('hashchange', write);
    return () => window.removeEventListener('hashchange', write);
  }, [variant]);

  const scan = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid gap-4">
        {!report && (
          <div className="grid gap-1.5">
            <p>{page.intro}</p>
            <p className="text-sm">{page.privacy}</p>
          </div>
        )}
        {running ? (
          <ScanProgress running={running} onCancel={cancel} cancelButton={cancelButton} />
        ) : (
          <ChooseFiles start={start} isCompact={report !== null} isDropping={isDropping && section === 'scan'} />
        )}
        {!report && <p className="text-sm text-muted-foreground">{page.resultLost}</p>}
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm font-medium">{message(texts)}</p>
      <div className="empty:hidden">
        {report && <ReportSection key={report.id} report={report} isRunning={running !== null} heading={reportHeading} />}
      </div>
    </div>
  );

  const { howItWorks } = page;
  const [onMetadata, onPixels, onLoss, onOnline, onCompliance] = howItWorks.limits;
  const how = (
    <section aria-labelledby="how-title" className="grid gap-5 text-sm">
      <div className="grid gap-2">
        <h2 id="how-title" className="text-xl font-semibold tracking-tight">{howItWorks.title}</h2>
        <p>{page.intro}</p>
        <p>{page.privacy}</p>
        <p>{page.uploadPrompt}</p>
      </div>
      <Points title={howItWorks.readTitle} points={howItWorks.read} />
      <Points
        title={howItWorks.limitsTitle}
        points={[onMetadata, onPixels, onLoss, texts.noMarkerWarning, onOnline, texts.details.explanations.notVerified, onCompliance]}
      />
      <section className="grid gap-2">
        <h3 className="font-semibold">{words.how.title}</h3>
        {words.how.text.map((text) => <p key={text}>{text}</p>)}
      </section>
    </section>
  );

  const footer = (
    <>
      {(report || section === 'declare') && <p>{page.privacy}</p>}
      <p>
        <a href="THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener" className="underline underline-offset-3 hover:text-foreground">
          {page.thirdPartyLicences}
        </a>
      </p>
    </>
  );

  const Shell = SHELLS[variant];
  return (
    <TextsContext value={texts}>
      <WordsContext value={words}>
        <Shell
          section={section}
          language={language}
          onLanguage={setLanguage}
          declare={declare}
          isDropping={isDropping && section === 'declare'}
          hasReport={report !== null}
          scan={scan}
          how={how}
          footer={footer}
          isScanning={isScanning}
          notice={isUnseen ? message(texts) : null}
          onCloseNotice={() => setIsUnseen(false)}
        />
        <Switcher variant={variant} onChange={setVariant} />
      </WordsContext>
    </TextsContext>
  );
}
