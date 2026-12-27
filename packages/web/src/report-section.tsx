import { useId, useState, type ReactNode, type RefObject } from 'react';
import { RULES_VERSION } from '@ai-media-inspector/core';
import { DETECTED_STATUSES, topTools, type Counts } from '@ai-media-inspector/report';
import { downloadCsv } from './download.ts';
import { NO_FILTERS, ProvenanceFilter, StatusFilter, type Filters } from './filters.tsx';
import { ImageList } from './image-list.tsx';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { ChevronIcon, DownloadIcon } from './ui/icons.tsx';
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
  const [{ filters, page: listPage }, setView] = useState({ filters: NO_FILTERS, page: 0 });
  // Other images are listed from the first page.
  const setFilters = (filters: Filters) => setView({ filters, page: 0 });
  const id = useId();

  const total = DETECTED_STATUSES.reduce((sum, status) => sum + counts.statuses[status], 0);
  const filterProps = { counts, total, filters, onChange: setFilters, isDisabled: isRunning };
  const hasCsv = !isRunning && total > 0;
  return (
    <section aria-labelledby={`${id}report`} className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref={heading} id={`${id}report`} tabIndex={-1} className="text-xl font-semibold tracking-tight">
          {page.report}
        </h2>
        {hasCsv && (
          <Button
            size="sm"
            aria-describedby={`${id}csv`}
            onClick={() => downloadCsv(texts, images, isPartial ? page.partialCsvFile : page.csvFile)}
          >
            <DownloadIcon />
            {page.downloadCsv}
          </Button>
        )}
      </div>
      {/* On a phone the list comes first. */}
      <p className="text-sm text-muted-foreground max-sm:order-last sm:-mt-2">
        {hasCsv && <span id={`${id}csv`}>{page.csvHolds} </span>}
        {page.resultLost}
      </p>

      <div className="grid gap-1.5 rounded-lg border bg-card px-3 py-2 text-sm">
        {isPartial && <p className="font-medium">{texts.partialReport}</p>}
        {!isRunning && total === 0 && <p className="font-medium">{texts.noImages}</p>}
        {unreadableFolders > 0 && (
          <p className="font-medium">
            {texts.foldersNotRead}: {texts.number(unreadableFolders)}
          </p>
        )}
        <p>{texts.noMarkerWarning}</p>
      </div>

      <div className="grid items-start gap-x-8 gap-y-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="grid gap-3 lg:gap-5">
          <div>
            <h3 id={`${id}status`} className="mb-1 text-sm font-semibold">
              {texts.imagesByStatus}
            </h3>
            <StatusFilter labelledBy={`${id}status`} {...filterProps} />
          </div>
          {total > 0 && (
            <>
              <Disclosure id={`${id}provenance`} title={texts.provenanceCounts.title}>
                <ProvenanceFilter labelledBy={`${id}provenance`} {...filterProps} />
              </Disclosure>
              <Disclosure id={`${id}tools`} title={texts.toolCounts.title}>
                <Tools counts={counts} labelledBy={`${id}tools`} />
              </Disclosure>
            </>
          )}
        </div>
        {images.length > 0 && (
          <ImageList
            images={images}
            filters={filters}
            onClear={() => setFilters(NO_FILTERS)}
            page={listPage}
            onPage={(page) => setView({ filters, page })}
          />
        )}
      </div>

      <p className="text-sm text-muted-foreground">{texts.rulesVersion(RULES_VERSION)}</p>
    </section>
  );
}

/** Beside the list on a wide screen, and open; above it on a narrow one, and closed, so that the list is not far down. */
function Disclosure({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  const [isWide] = useState(() => matchMedia('(min-width: 64rem)').matches);
  return (
    <details open={isWide} className="group border-t pt-3">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md [&::-webkit-details-marker]:hidden">
        <h3 id={id} className="text-sm font-semibold">
          {title}
        </h3>
        <ChevronIcon className="text-muted-foreground group-open:rotate-180" />
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}

function Tools({ counts, labelledBy }: { readonly counts: Counts; readonly labelledBy: string }) {
  const { number, toolCounts } = useTexts();
  const tools = topTools(counts);
  return (
    <>
      {tools.length > 0 && (
        // Without a marker, WebKit calls it a list only if told so.
        <ul role="list" aria-labelledby={labelledBy} translate="no" className="grid text-sm sm:max-lg:grid-cols-2 sm:max-lg:gap-x-8">
          {tools.map(([tool, images]) => (
            <li key={tool} className="flex justify-between gap-4 py-1">
              {tool} <span className="tabular-nums">{number(images)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{tools.length > 0 ? toolCounts.meaning : toolCounts.none}</p>
    </>
  );
}
