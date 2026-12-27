// PROTOTYPE, throwaway: the few pieces the variants share. Each has its own layout.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { DetectedStatus } from '@imprinta/core';
import { DETECTED_STATUSES, type Counts } from '@imprinta/report';
import { RULES_VERSION } from '@imprinta/core';
import { downloadCsv } from '../download.ts';
import type { FoundFile } from '../files.ts';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import { DownloadIcon, FileIcon } from '../ui/icons.tsx';
import type { Report } from '../use-scan.ts';
import type { Entry } from './entries.ts';
import { useWords } from './words.ts';

export interface VariantProps {
  readonly report: Report;
  readonly entries: readonly Entry[];
  readonly isRunning: boolean;
  readonly heading: RefObject<HTMLHeadingElement | null>;
  /** Only F can do without the pictures. */
  readonly hasPreviews?: boolean;
}

/** The title, the CSV and what is wrong with the whole Report; `children` once there are images to show. */
export function ReportFrame({ report, isRunning, heading, children }: Omit<VariantProps, 'entries'> & { readonly children: ReactNode }) {
  const texts = useTexts();
  const { page } = texts;
  const { images, isPartial, unreadableFolders } = report;
  return (
    <section aria-labelledby="report" className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 ref={heading} id="report" tabIndex={-1} className="text-xl font-semibold tracking-tight">
          {page.report}
        </h2>
        {images.length > 0 && (
          <Button size="sm" title={page.csvHolds} onClick={() => downloadCsv(texts, images, isPartial ? page.partialCsvFile : page.csvFile)}>
            <DownloadIcon />
            {page.downloadCsv}
          </Button>
        )}
      </div>
      {(isPartial || unreadableFolders > 0 || (!isRunning && images.length === 0)) && (
        <div className="grid gap-1.5 rounded-lg border bg-card px-3 py-2 text-sm font-medium">
          {isPartial && <p>{texts.partialReport}</p>}
          {!isRunning && images.length === 0 && <p>{texts.noImages}</p>}
          {unreadableFolders > 0 && (
            <p>
              {texts.foldersNotRead}: {texts.number(unreadableFolders)}
            </p>
          )}
        </div>
      )}
      {isRunning ? <Counting counts={report.counts} /> : images.length > 0 && children}
      <p className="text-sm text-muted-foreground">
        {page.resultLost} {texts.rulesVersion(RULES_VERSION)}
      </p>
    </section>
  );
}

function Counting({ counts }: { readonly counts: Counts }) {
  const { number } = useTexts();
  const { counting } = useWords();
  return (
    <div className="grid gap-3 text-sm">
      <h3 className="font-semibold">{counting}</h3>
      <StatusBar statuses={counts.statuses} />
      <ul role="list" className="flex flex-wrap gap-x-6 gap-y-1">
        {DETECTED_STATUSES.map((status) => (
          <li key={status} className="flex gap-2">
            <StatusLabel status={status} />
            <span className="tabular-nums">{number(counts.statuses[status])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FILLS: Readonly<Record<DetectedStatus, string>> = {
  generated: 'bg-generated',
  edited: 'bg-edited',
  review: 'bg-review',
  no_marker: 'bg-unread/45',
  // Hatched, because its grey is that of the one before.
  unsupported: 'border border-unread bg-[repeating-linear-gradient(45deg,var(--unread)_0_1px,transparent_1px_5px)]',
  error: 'bg-error',
};

/** One bar for all the statuses. It repeats the counts that stand beside it in words, so it is not announced. */
export function StatusBar({
  statuses,
  isThin = false,
  onChoose,
}: {
  readonly statuses: Counts['statuses'];
  readonly isThin?: boolean;
  readonly onChoose?: (status: DetectedStatus) => void;
}) {
  const texts = useTexts();
  return (
    <div aria-hidden="true" className={classNames('flex gap-0.5 overflow-hidden', isThin ? 'h-1.5 rounded-xs' : 'h-7 rounded-md')}>
      {DETECTED_STATUSES.map(
        (status) =>
          statuses[status] > 0 && (
            <div
              key={status}
              title={`${texts.statuses[status]}: ${texts.number(statuses[status])}`}
              className={classNames(isThin ? 'min-w-0.5' : 'min-w-1.5', FILLS[status], onChoose && 'cursor-pointer hover:opacity-80')}
              style={{ flexGrow: statuses[status], flexBasis: 0 }}
              onClick={onChoose && (() => onChoose(status))}
            />
          ),
      )}
    </div>
  );
}

/**
 * The image itself, from the file on this device. Its object URL lives only
 * while the picture is on the screen or near it. When the browser cannot show
 * it, its place says so.
 */
export function Picture({ file, name, className, isWhole = false }: { readonly file: FoundFile | null; readonly name: string; readonly className?: string; readonly isWhole?: boolean }) {
  const { noPreview, shownBy } = useWords();
  const box = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState<FoundFile | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver((seen) => setIsNear(seen.at(-1)!.isIntersecting), { rootMargin: '300px' });
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isNear || !file) return;
    let made: string | null = null;
    let isGone = false;
    const show = async () => {
      const opened = await file.open();
      if (isGone) return;
      made = URL.createObjectURL(opened);
      setUrl(made);
    };
    show().catch(() => setFailed(file));
    return () => {
      isGone = true;
      if (made !== null) URL.revokeObjectURL(made);
      setUrl(null);
    };
  }, [isNear, file]);

  const hasFailed = file === null || failed === file;
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).slice(0, 5).toUpperCase() : '';
  return (
    <div ref={box} className={classNames('@container relative overflow-hidden bg-muted', className)}>
      {hasFailed ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-1 text-center text-xs text-muted-foreground" title={shownBy}>
          <FileIcon className="size-5" />
          <span className="font-semibold">{extension}</span>
          <span className="hidden @[8rem]:block">{noPreview}</span>
        </span>
      ) : (
        url !== null && (
          // The name is always beside it.
          <img src={url} alt="" decoding="async" draggable={false} onError={() => setFailed(file)} className={classNames('absolute inset-0 size-full', isWhole ? 'object-contain' : 'object-cover')} />
        )
      )}
    </div>
  );
}

/** Which rows of a long list to draw: those in sight, all as high as `rowHeight`. */
export function useWindow(count: number, rowHeight: number) {
  const box = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({ first: 0, last: 30 });
  const update = useCallback(() => {
    const element = box.current;
    if (!element) return;
    const first = Math.max(0, Math.floor(element.scrollTop / rowHeight) - 8);
    const last = Math.ceil((element.scrollTop + element.clientHeight) / rowHeight) + 8;
    setRange((old) => (old.first === first && old.last === last ? old : { first, last }));
  }, [rowHeight]);
  useLayoutEffect(update, [update, count]);
  useEffect(() => {
    const observer = new ResizeObserver(update);
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [update]);
  const first = Math.min(range.first, count);
  const last = Math.min(range.last, count);
  return { box, onScroll: update, first, last, before: first * rowHeight, after: (count - last) * rowHeight };
}

/** A button that stays pressed, for a filter. */
export function Chip({ isOn, onClick, children, images }: { readonly isOn: boolean; readonly onClick: () => void; readonly children: ReactNode; readonly images: number }) {
  const { number } = useTexts();
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-input px-3 text-sm whitespace-nowrap hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:ring-1 aria-pressed:ring-foreground"
    >
      {children}
      <span className="tabular-nums">{number(images)}</span>
    </button>
  );
}

export function FileName({ name, className }: { readonly name: string; readonly className?: string }) {
  return (
    <bdi translate="no" title={name} className={className}>
      {name}
    </bdi>
  );
}
