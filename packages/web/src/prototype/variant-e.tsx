// PROTOTYPE, throwaway: variant E, "Analisi". Figures that filter, folders that set what they are about, a dense table.
import { useMemo, useState, type ReactNode } from 'react';
import type { DetectedStatus, DetectionResult } from '@imprinta/core';
import {
  combinationOf,
  countImage,
  DETECTED_STATUSES,
  isC2paOnline,
  NO_COUNTS,
  printable,
  topTools,
  type Counts,
  type ProvenanceCombination,
} from '@imprinta/report';
import { ImageDetails } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import { Dialog, DialogContent } from '../ui/dialog.tsx';
import { ChevronIcon, CloseIcon } from '../ui/icons.tsx';
import { FileName, ReportFrame, StatusBar, useWindow, type VariantProps } from './common.tsx';
import { c2paDeclaration, iptcDeclaration, type Entry } from './entries.ts';
import { useWords, type Words } from './words.ts';

type Provenance = ProvenanceCombination | 'online' | 'unknown';

export interface Filters {
  readonly status: DetectedStatus | null;
  readonly provenance: Provenance | null;
  readonly tool: string | null;
}

export const NO_FILTERS: Filters = { status: null, provenance: null, tool: null };

export function VariantE(props: VariantProps) {
  return (
    <ReportFrame {...props}>
      <Analysis entries={props.entries} />
    </ReportFrame>
  );
}

function Analysis({ entries }: { readonly entries: readonly Entry[] }) {
  const texts = useTexts();
  const words = useWords();
  const { page, number } = texts;
  const { analysis } = words;
  const [folder, setFolder] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);

  // The folder sets what the figures are about; the figures filter the table.
  const inFolder = useMemo(
    () => (folder === '' ? entries : entries.filter((entry) => entry.folder === folder || entry.folder.startsWith(`${folder}/`))),
    [entries, folder],
  );
  const counts = useMemo(() => inFolder.reduce((sum, { result }) => countImage(sum, result), NO_COUNTS), [inFolder]);
  const chosen = useMemo(
    () =>
      inFolder.filter(({ result }) => passes(filters, result)),
    [inFolder, filters],
  );
  /** Chooses a figure, or lets it go when it is the chosen one. */
  const toggle = <Key extends keyof Filters>(key: Key, value: Filters[Key]) =>
    setFilters((old) => ({ ...old, [key]: old[key] === value ? null : value }));

  const active = useFilterNames(filters);

  return (
    <div className="grid gap-4">
      <div className="grid gap-x-8 gap-y-5 rounded-xl border bg-card p-4 lg:grid-cols-[minmax(0,1fr)_17rem_17rem]">
        <p className="-mb-2 text-sm lg:col-span-3">
          {analysis.figuresOf} <FileName name={folder || analysis.everything} className="font-semibold wrap-anywhere" /> · {page.images}: {number(inFolder.length)}
        </p>
        <Overview counts={counts} total={inFolder.length} filters={filters} onToggle={toggle} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <Folders entries={entries} chosen={folder} onChoose={setFolder} />
        <div className="grid min-w-0 gap-2">
          <div className="flex min-h-8 flex-wrap items-center gap-2 text-sm">
            <p role="status" className="mr-auto font-semibold tabular-nums">
              {chosen.length === 0 ? page.noneWithFilters : words.shown(number(chosen.length), number(entries.length))}
            </p>
            {active.map(([key, name]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilters({ ...filters, [key]: null })}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-muted px-2 font-medium hover:outline"
              >
                {name}
                <CloseIcon className="size-3" />
              </button>
            ))}
            {active.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => setFilters(NO_FILTERS)}>
                {page.clearFilters}
              </Button>
            )}
          </div>
          <Table entries={chosen} />
          <p className="text-xs text-muted-foreground">{words.signatureNote}</p>
        </div>
      </div>
    </div>
  );
}

/** Whether every filter lets an image through. */
export function passes({ status, provenance, tool }: Filters, result: DetectionResult): boolean {
  if (status !== null && result.status !== status) return false;
  if (tool !== null && !result.ai_tools.includes(tool)) return false;
  if (provenance === null) return true;
  return provenance === 'online' ? isC2paOnline(result) : (combinationOf(result) ?? 'unknown') === provenance;
}

/** The filters that are on, by name. */
export function useFilterNames(filters: Filters): readonly (readonly [keyof Filters, string])[] {
  const texts = useTexts();
  const words = useWords();
  const { status, provenance, tool } = filters;
  const active: (readonly [keyof Filters, string])[] = [];
  if (status) active.push(['status', texts.statuses[status]]);
  if (provenance === 'online') active.push(['provenance', texts.page.onlineOnly]);
  else if (provenance === 'unknown') active.push(['provenance', `${words.metadata}: ${words.analysis.unknown}`]);
  else if (provenance) active.push(['provenance', texts.provenanceCounts.combinations[provenance]]);
  if (tool) active.push(['tool', tool]);
  return active;
}

export interface OverviewProps {
  readonly counts: Counts;
  readonly total: number;
  readonly filters: Filters;
  readonly onToggle: <Key extends keyof Filters>(key: Key, value: Filters[Key]) => void;
}

/** The three figures, each of whose numbers is a filter. */
function Overview({ counts, total, filters: { status, provenance, tool }, onToggle }: OverviewProps) {
  const texts = useTexts();
  const words = useWords();
  const { analysis } = words;
  return (
    <>
        <Figure title={texts.imagesByStatus} note={texts.noMarkerWarning}>
          <StatusBar statuses={counts.statuses} onChoose={(value) => onToggle('status', value)} />
          <div className="mt-2 grid gap-x-3 sm:grid-cols-2 xl:grid-cols-3">
            {DETECTED_STATUSES.map((value) => (
              <FigureButton key={value} isOn={status === value} images={counts.statuses[value]} onClick={() => onToggle('status', value)}>
                <StatusLabel status={value} />
              </FigureButton>
            ))}
          </div>
        </Figure>
        <Figure title={words.metadata} note={analysis.metadataNote}>
          <Matrix counts={counts} total={total} chosen={provenance} onChoose={(value) => onToggle('provenance', value)} />
        </Figure>
        <Figure title={texts.toolCounts.title} note={analysis.toolsNote}>
          <Tools counts={counts} chosen={tool} onChoose={(value) => onToggle('tool', value)} />
        </Figure>
    </>
  );
}

export function Figure({ title, note, children }: { readonly title: string; readonly note: string | null; readonly children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
      {note !== null && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

interface FigureButtonProps {
  readonly isOn: boolean;
  readonly images: number;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

export function FigureButton({ isOn, images, onClick, children }: FigureButtonProps) {
  const { number } = useTexts();
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={classNames(
        'flex min-h-7 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 text-left text-sm hover:bg-muted aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-foreground',
        images === 0 && 'text-muted-foreground',
      )}
    >
      {children}
      <span className="tabular-nums">{number(images)}</span>
    </button>
  );
}

interface MatrixProps {
  readonly counts: Counts;
  readonly total: number;
  readonly chosen: Provenance | null;
  readonly onChoose: (value: Provenance) => void;
}

/** IPTC across, C2PA down; what fits in neither is under it. */
export function Matrix({ counts, total, chosen, onChoose }: MatrixProps) {
  const texts = useTexts();
  const { number, page } = texts;
  const { analysis } = useWords();
  const known = Object.values(counts.provenance).reduce((sum, images) => sum + images, 0);
  const cell = (value: ProvenanceCombination) => (
    <td className="p-0.5">
      <button
        type="button"
        aria-pressed={chosen === value}
        aria-label={`${texts.provenanceCounts.combinations[value]}: ${number(counts.provenance[value])}`}
        title={texts.provenanceCounts.combinations[value]}
        onClick={() => onChoose(value)}
        className="h-10 w-full cursor-pointer rounded-md border bg-background text-base tabular-nums hover:border-input aria-pressed:border-foreground aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-foreground"
      >
        {number(counts.provenance[value])}
      </button>
    </td>
  );
  const head = 'px-1 text-xs font-medium whitespace-nowrap';
  return (
    <>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <td className="w-16" />
            <th scope="col" className={head}>IPTC: {analysis.yes}</th>
            <th scope="col" className={head}>IPTC: {analysis.no}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={`${head} text-left`}>C2PA: {analysis.yes}</th>
            {cell('iptc_and_c2pa')}
            {cell('c2pa_only')}
          </tr>
          <tr>
            <th scope="row" className={`${head} text-left`}>C2PA: {analysis.no}</th>
            {cell('iptc_only')}
            {cell('neither')}
          </tr>
        </tbody>
      </table>
      <div className="mt-1">
        <FigureButton isOn={chosen === 'unknown'} images={total - known} onClick={() => onChoose('unknown')}>
          {analysis.unknown}
        </FigureButton>
        <FigureButton isOn={chosen === 'online'} images={counts.c2paOnline} onClick={() => onChoose('online')}>
          {page.onlineOnly}
        </FigureButton>
      </div>
    </>
  );
}

function Tools({ counts, chosen, onChoose }: { readonly counts: Counts; readonly chosen: string | null; readonly onChoose: (tool: string) => void }) {
  const { number, toolCounts } = useTexts();
  const tools = topTools(counts);
  const most = tools[0]?.[1] ?? 1;
  if (tools.length === 0) return <p className="text-sm">{toolCounts.none}</p>;
  return (
    <ul role="list" translate="no" className="max-h-44 overflow-y-auto">
      {tools.map(([tool, images]) => (
        <li key={tool}>
          <button
            type="button"
            aria-pressed={chosen === tool}
            onClick={() => onChoose(tool)}
            className="grid w-full cursor-pointer grid-cols-[7.5rem_1fr_auto] items-center gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-muted aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-foreground aria-pressed:ring-inset"
          >
            <span className="truncate">{tool}</span>
            <span aria-hidden="true" className="h-2">
              <span className="block h-full rounded-r-sm bg-foreground/60" style={{ width: `${(images / most) * 100}%` }} />
            </span>
            <span className="tabular-nums">{number(images)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface Folder {
  readonly path: string;
  readonly name: string;
  readonly folders: Map<string, Folder>;
  counts: Counts;
  images: number;
}

function treeOf(entries: readonly Entry[]): Folder {
  const root: Folder = { path: '', name: '', folders: new Map(), counts: NO_COUNTS, images: 0 };
  for (const { folder, result } of entries) {
    let node = root;
    const add = () => {
      node.counts = countImage(node.counts, result);
      node.images++;
    };
    add();
    for (const name of folder === '' ? [] : folder.split('/')) {
      let next = node.folders.get(name);
      if (!next) {
        next = { path: node.path === '' ? name : `${node.path}/${name}`, name, folders: new Map(), counts: NO_COUNTS, images: 0 };
        node.folders.set(name, next);
      }
      node = next;
      add();
    }
  }
  return root;
}

function Folders({ entries, chosen, onChoose }: { readonly entries: readonly Entry[]; readonly chosen: string; readonly onChoose: (path: string) => void }) {
  const { analysis } = useWords();
  const tree = useMemo(() => treeOf(entries), [entries]);
  const [isWide] = useState(() => matchMedia('(min-width: 64rem)').matches);
  return (
    <details open={isWide} className="group rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <h3>{analysis.folders}</h3>
        <ChevronIcon className="group-open:rotate-180" />
      </summary>
      <ul role="list" className="max-h-[36rem] overflow-y-auto border-t p-1.5">
        <FolderRow folder={{ ...tree, name: analysis.everything, folders: new Map() }} depth={0} chosen={chosen} onChoose={onChoose} />
        {[...tree.folders.values()].map((folder) => (
          <FolderRow key={folder.path} folder={folder} depth={0} chosen={chosen} onChoose={onChoose} />
        ))}
      </ul>
    </details>
  );
}

function FolderRow({ folder, depth, chosen, onChoose }: { readonly folder: Folder; readonly depth: number; readonly chosen: string; readonly onChoose: (path: string) => void }) {
  const { number } = useTexts();
  const { analysis } = useWords();
  const [isOpen, setIsOpen] = useState(depth === 0);
  const hasFolders = folder.folders.size > 0;
  return (
    <li>
      <div className="flex items-start" style={{ paddingLeft: Math.min(depth, 6) * 12 }}>
        {hasFolders ? (
          <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? analysis.shut : analysis.open}: ${folder.name}`} onClick={() => setIsOpen(!isOpen)} className="mt-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-muted">
            <ChevronIcon className={isOpen ? 'size-3.5' : 'size-3.5 -rotate-90'} />
          </button>
        ) : (
          <span className="w-7 shrink-0" />
        )}
        <button
          type="button"
          aria-pressed={chosen === folder.path}
          onClick={() => onChoose(folder.path)}
          className="grid min-w-0 flex-1 cursor-pointer gap-1 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted aria-pressed:bg-muted aria-pressed:font-semibold"
        >
          <span className="flex justify-between gap-2">
            <FileName name={folder.name} className="truncate" />
            <span className="tabular-nums">{number(folder.images)}</span>
          </span>
          <StatusBar statuses={folder.counts.statuses} isThin />
        </button>
      </div>
      {isOpen && hasFolders && (
        <ul role="list">
          {[...folder.folders.values()].map((child) => (
            <FolderRow key={child.path} folder={child} depth={depth + 1} chosen={chosen} onChoose={onChoose} />
          ))}
        </ul>
      )}
    </li>
  );
}

type Column = 'file' | 'status' | 'iptc' | 'c2pa' | 'tool' | 'software';

function valueOf(column: Column, { result, folder, name }: Entry, words: Words): string {
  switch (column) {
    case 'file':
      return `${name} ${folder}`;
    case 'status':
      return String(DETECTED_STATUSES.indexOf(result.status));
    case 'iptc':
      return words.short[iptcDeclaration(result)];
    case 'c2pa':
      return words.short[c2paDeclaration(result)];
    case 'tool':
      return result.ai_tools.join(', ');
    case 'software':
      return printable(result.tool ?? '');
  }
}

const ROW = 44;

function Table({ entries }: { readonly entries: readonly Entry[] }) {
  const texts = useTexts();
  const words = useWords();
  const [sort, setSort] = useState<{ readonly column: Column; readonly isDown: boolean } | null>(null);
  const [opened, setOpened] = useState<{ readonly entry: Entry; readonly opener: HTMLElement } | null>(null);

  const sorted = useMemo(() => {
    if (!sort) return entries;
    const { compare } = new Intl.Collator(undefined, { numeric: true });
    const isBlank = (value: string) => value === '' || value === words.short.absent;
    return entries
      .map((entry) => ({ entry, value: valueOf(sort.column, entry, words) }))
      // What is not there goes last, whichever the direction.
      .sort((a, b) => Number(isBlank(a.value)) - Number(isBlank(b.value)) || compare(a.value, b.value) * (sort.isDown ? -1 : 1))
      .map(({ entry }) => entry);
  }, [entries, sort, words]);
  const { box, onScroll, first, last, before, after } = useWindow(sorted.length, ROW);

  const columns: readonly (readonly [Column, string, string])[] = [
    ['file', texts.page.file, 'max-sm:w-1/2'],
    ['status', texts.page.status, 'sm:w-52'],
    ['iptc', 'IPTC', 'w-26 max-sm:hidden'],
    ['c2pa', 'C2PA', 'w-34 max-sm:hidden'],
    ['tool', words.tool, 'w-36 max-md:hidden'],
    ['software', words.analysis.software, 'w-40 max-xl:hidden'],
  ];
  return (
    <div ref={box} onScroll={onScroll} className="max-h-[max(24rem,calc(100dvh-8rem))] overflow-y-auto rounded-xl border">
      <table aria-rowcount={sorted.length + 1} aria-label={texts.page.images} className="w-full table-fixed border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-1 bg-background text-left">
          <tr>
            {columns.map(([column, title, width]) => {
              const isSorted = sort?.column === column;
              return (
                <th key={column} scope="col" aria-sort={isSorted ? (sort.isDown ? 'descending' : 'ascending') : undefined} className={`border-b px-1 py-1 font-medium ${width}`}>
                  <button
                    type="button"
                    onClick={() => setSort(isSorted && sort.isDown ? null : { column, isDown: isSorted })}
                    className="flex min-h-7 w-full cursor-pointer items-center gap-1 rounded-md px-1.5 hover:bg-muted"
                  >
                    {title}
                    <ChevronIcon className={classNames('size-3', isSorted ? sort.isDown ? '' : 'rotate-180' : 'opacity-25')} />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {before > 0 && <tr aria-hidden="true"><td style={{ height: before }} /></tr>}
          {sorted.slice(first, last).map((entry, offset) => {
            const { result, name, folder } = entry;
            const cell = 'truncate border-b px-2.5';
            return (
              <tr key={entry.index} aria-rowindex={first + offset + 2} style={{ height: ROW }} className="hover:bg-muted/50">
                <th scope="row" className="border-b px-2.5 text-left font-normal">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={({ currentTarget }) => setOpened({ entry, opener: currentTarget })}
                    className="grid w-full cursor-pointer text-left leading-tight focus-visible:outline-offset-0"
                  >
                    <FileName name={name} className="truncate pb-0.5 underline decoration-input underline-offset-3" />
                    <FileName name={folder} className="truncate text-xs text-muted-foreground" />
                  </button>
                </th>
                <td className={`${cell} max-sm:text-xs/4 max-sm:whitespace-normal`}>
                  <StatusLabel status={result.status} />
                </td>
                <td className={`${cell} max-sm:hidden`}>{valueOf('iptc', entry, words)}</td>
                <td className={`${cell} max-sm:hidden`}>{valueOf('c2pa', entry, words)}</td>
                <td translate="no" className={`${cell} max-md:hidden`} title={result.ai_tools.join(', ')}>
                  {valueOf('tool', entry, words) || '–'}
                </td>
                <td className={`${cell} max-xl:hidden`}>{result.tool ? <FileName name={printable(result.tool)} /> : '–'}</td>
              </tr>
            );
          })}
          {after > 0 && <tr aria-hidden="true"><td style={{ height: after }} /></tr>}
        </tbody>
      </table>
      <Dialog open={opened !== null} onOpenChange={(isOpen) => !isOpen && setOpened(null)}>
        {opened && (
          <DialogContent title={texts.page.imageDetails} finalFocus={() => opened.opener.isConnected && opened.opener}>
            <ImageDetails path={opened.entry.image.path} result={opened.entry.result} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
