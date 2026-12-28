import { useId, type RefObject } from 'react';
import { DownloadIcon, InfoIcon } from 'lucide-react';
import { RULES_VERSION } from '@imprinta/core';
import { DETECTED_STATUSES, type Counts } from '@imprinta/report';
import { downloadCsv } from './download.ts';
import { useTexts } from './language.ts';
import { ReportView } from './report-view.tsx';
import { StatusBar } from './status-bar.tsx';
import { StatusBadge } from './status-label.tsx';
import { Alert, AlertTitle } from './ui/alert.tsx';
import { Button } from './ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.tsx';
import type { Report } from './use-scan.ts';

interface ReportSectionProps {
  readonly report: Report;
  readonly isRunning: boolean;
  readonly heading: RefObject<HTMLHeadingElement | null>;
}

export function ReportSection({ report, isRunning, heading }: ReportSectionProps) {
  const texts = useTexts();
  const { page } = texts;
  const { counts, images, unreadableFolders, isPartial } = report;
  const id = useId();

  const isEmpty = !isRunning && images.length === 0;
  return (
    <section aria-labelledby={`${id}report`} className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref={heading} id={`${id}report`} tabIndex={-1} className="text-xl font-semibold tracking-tight">
          {page.report}
        </h2>
        {/* Before the button that saves the result, and under it on a phone. */}
        <p className="min-w-0 text-sm text-muted-foreground max-sm:order-last max-sm:basis-full sm:flex-1 sm:text-right">{page.resultLost}</p>
        {images.length > 0 && (
          <Button
            size="sm"
            aria-describedby={`${id}csv`}
            onClick={() => downloadCsv(texts, images, isPartial ? page.partialCsvFile : page.csvFile)}
          >
            <DownloadIcon data-icon="inline-start" />
            {page.downloadCsv}
          </Button>
        )}
      </div>

      {(isPartial || isEmpty || unreadableFolders > 0) && (
        <Alert>
          <InfoIcon />
          <AlertTitle className="grid gap-1.5">
            {isPartial && <p>{texts.partialReport}</p>}
            {isEmpty && <p>{texts.noImages}</p>}
            {unreadableFolders > 0 && (
              <p>
                {texts.foldersNotRead}: {texts.number(unreadableFolders)}
              </p>
            )}
          </AlertTitle>
        </Alert>
      )}

      {isRunning && <CountsSoFar counts={counts} />}
      {images.length > 0 && <ReportView images={images} counts={counts} />}

      <p className="text-sm text-muted-foreground">
        {images.length > 0 && <span id={`${id}csv`}>{page.csvHolds} </span>}
        {texts.rulesVersion(RULES_VERSION)}
      </p>
    </section>
  );
}

/** What there is to show until the Scan ends, and gives its images. */
function CountsSoFar({ counts }: { readonly counts: Counts }) {
  const { number, page } = useTexts();
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>{page.soFar}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <StatusBar statuses={counts.statuses} />
        <ul role="list" className="flex flex-wrap gap-2">
          {DETECTED_STATUSES.map((status) => (
            <li key={status} className="flex max-w-full">
              <StatusBadge status={status} count={number(counts.statuses[status])} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
