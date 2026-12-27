// PROTOTYPE, throwaway: variant F, "Mix". D's numbers and groups, E's overview and dialog, all of it collapsible.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { DETECTED_STATUSES } from '@imprinta/report';
import { ImageDetails } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import { Dialog, DialogContent } from '../ui/dialog.tsx';
import { ChevronIcon, CloseIcon } from '../ui/icons.tsx';
import { FileName, Picture, ReportFrame, StatusBar, type VariantProps } from './common.tsx';
import { declaresAi, reasonOf, type Entry } from './entries.ts';
import { prioritiesOf, type Group } from './variant-d.tsx';
import { NO_FILTERS, Overview, passes, useFilterNames, type Filters } from './variant-e.tsx';
import { useWords } from './words.ts';

/** With so few images on the page, everything is open. */
const FEW = 12;
const FIRST_ROWS = 5;
const MORE_ROWS = 50;

type SectionId = 'look' | 'declared' | 'rest';

/** A group with the images that the filters let through. */
interface ShownGroup extends Group {
  readonly total: number;
}

interface Section {
  readonly id: SectionId;
  readonly title: string;
  readonly lead: string;
  readonly groups: readonly ShownGroup[];
  readonly images: number;
  readonly total: number;
}

/** What a person has asked for. Other filters start again from what is open by itself. */
interface View {
  readonly filters: Filters;
  readonly search: string;
  /** Sections and groups opened or closed by hand. */
  readonly toggled: Readonly<Record<string, boolean>>;
  /** Rows shown in a group, when more than the first. */
  readonly rows: Readonly<Record<string, number>>;
}

const FIRST_VIEW: View = { filters: NO_FILTERS, search: '', toggled: {}, rows: {} };

export function VariantF(props: VariantProps) {
  return (
    <ReportFrame {...props}>
      <Mix {...props} />
    </ReportFrame>
  );
}

function Mix({ report: { counts }, entries, hasPreviews = false }: VariantProps) {
  const texts = useTexts();
  const words = useWords();
  const { page, number } = texts;
  const { priority, mix } = words;
  const [view, setView] = useState(FIRST_VIEW);
  const [opened, setOpened] = useState<{ readonly group: string; readonly index: number } | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const { filters, search } = view;

  const all = useMemo(() => prioritiesOf(entries, texts, words), [entries, texts, words]);
  const names = useFilterNames(filters);
  const isFiltered = names.length > 0 || search.trim() !== '';

  const sections = useMemo(() => {
    const parts = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const isShown = ({ result, folder, name }: Entry) => {
      if (!passes(filters, result)) return false;
      const path = `${folder}/${name}`.toLocaleLowerCase();
      return parts.every((part) => path.includes(part));
    };
    const section = (id: SectionId, title: string, lead: string, groups: readonly Group[]): Section => {
      const shown = groups.map((group) => ({ ...group, entries: group.entries.filter(isShown), total: group.entries.length }));
      return {
        id,
        title,
        lead,
        groups: shown.filter((group) => group.entries.length > 0),
        images: shown.reduce((sum, group) => sum + group.entries.length, 0),
        total: shown.reduce((sum, group) => sum + group.total, 0),
      };
    };
    return [
      section('look', priority.look, all.look.length > 0 ? priority.lookLead : priority.nothingToLook, all.look),
      section('declared', priority.declares, all.declared.length > 0 ? priority.declaresLead : priority.noneDeclares, all.declared),
      section('rest', priority.rest, `${mix.restLead} ${texts.noMarkerWarning}`, all.rest),
    ];
  }, [all, filters, search, priority, mix, texts]);
  const images = sections.reduce((sum, section) => sum + section.images, 0);

  // What is open by itself: all of a few images; else the first section that has some, with its first group.
  const withImages = sections.filter((section) => section.images > 0);
  const isOpen = (key: string): boolean => {
    const byHand = view.toggled[key];
    if (byHand !== undefined) return byHand;
    if (images <= FEW) return true;
    const first = withImages[0];
    return key === first?.id || key === first?.groups[0]?.key || (isFiltered && withImages.some(({ id }) => id === key));
  };
  const toggle = (key: string, isNowOpen: boolean) => setView((old) => ({ ...old, toggled: { ...old.toggled, [key]: isNowOpen } }));
  const toggleAll = (isNowOpen: boolean) => {
    const keys = sections.flatMap(({ id, groups }) => [id, ...groups.map(({ key }) => key)]);
    setView((old) => ({ ...old, toggled: Object.fromEntries(keys.map((key) => [key, isNowOpen])) }));
  };
  const filter = (next: Partial<Pick<View, 'filters' | 'search'>>) => setView((old) => ({ ...FIRST_VIEW, filters: old.filters, search: old.search, ...next }));
  const clear = () => {
    filter({ filters: NO_FILTERS, search: '' });
    // The button goes away with the filters.
    searchBox.current?.focus({ preventScroll: true });
  };
  const count = (shown: number, total: number) => (isFiltered ? mix.of(number(shown), number(total)) : number(total));

  const group = opened && sections.flatMap(({ groups }) => groups).find(({ key }) => key === opened.group);
  const position = group ? group.entries.findIndex(({ index }) => index === opened.index) : -1;
  const goTo = (next: number) => {
    const entry = group?.entries[next];
    if (!group || !entry) return;
    setOpened({ group: group.key, index: entry.index });
    // Its row has to be there when the dialog closes.
    const { key } = group;
    if (next >= rowsOf(group, view.rows[key])) setView((old) => ({ ...old, rows: { ...old.rows, [key]: next + 1 } }));
  };

  return (
    <div className="grid gap-4">
      <nav aria-label={mix.sections} className="grid grid-cols-3 gap-2 sm:gap-3">
        {sections.map(({ id, title, images, total }) => (
          <button
            key={id}
            type="button"
            aria-disabled={images === 0}
            onClick={() => {
              if (images === 0) return;
              flushSync(() => toggle(id, true));
              const heading = document.getElementById(id);
              heading?.focus({ preventScroll: true });
              heading?.scrollIntoView({ block: 'start' });
            }}
            className="grid cursor-pointer content-start rounded-xl border bg-card p-3 text-left hover:border-input aria-disabled:cursor-default aria-disabled:border-dashed aria-disabled:text-muted-foreground sm:px-4"
          >
            <span className="tabular-nums">
              <span className="text-2xl font-semibold sm:text-3xl">{number(images)}</span>
              {isFiltered && <span className="text-sm text-muted-foreground"> {mix.outOf(number(total))}</span>}
            </span>
            <span className={classNames('text-sm', images > 0 && 'underline decoration-input underline-offset-3')}>{title}</span>
          </button>
        ))}
      </nav>

      <OverviewPanel title={`${mix.overview} (${number(entries.length)})`} counts={counts}>
        <Overview
          counts={counts}
          total={entries.length}
          filters={filters}
          onToggle={(key, value) => filter({ filters: { ...filters, [key]: filters[key] === value ? null : value } })}
        />
      </OverviewPanel>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={searchBox}
            type="search"
            aria-label={words.search}
            placeholder={words.search}
            value={search}
            onChange={({ target }) => filter({ search: target.value })}
            className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground max-sm:basis-full sm:max-w-sm"
          />
          <span className="flex gap-2 sm:ml-auto">
            <Button size="sm" variant="outline" onClick={() => toggleAll(true)}>
              {mix.openAll}
            </Button>
            <Button size="sm" variant="outline" onClick={() => toggleAll(false)}>
              {mix.closeAll}
            </Button>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p role="status" className="font-semibold tabular-nums empty:hidden">
            {isFiltered && (images === 0 ? page.noneWithFilters : words.shown(number(images), number(entries.length)))}
          </p>
          {names.map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-label={mix.removeFilter(name)}
              onClick={() => {
                filter({ filters: { ...filters, [key]: null } });
                searchBox.current?.focus({ preventScroll: true });
              }}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-muted px-2 font-medium hover:outline"
            >
              {name}
              <CloseIcon className="size-3" />
            </button>
          ))}
          {isFiltered && (
            <Button size="sm" variant="outline" onClick={clear}>
              {page.clearFilters}
            </Button>
          )}
        </div>
      </div>

      {sections.map(({ id, title, lead, groups, images, total }) => {
        // Left out by the filters, or empty with nothing to say.
        if (images === 0 && (isFiltered || id === 'rest')) return null;
        return (
          <Collapsible
            key={id}
            level="section"
            id={id}
            title={title}
            count={count(images, total)}
            lead={lead}
            isOpen={images > 0 && isOpen(id)}
            onToggle={images > 0 ? (isNowOpen) => toggle(id, isNowOpen) : null}
          >
            <div className="divide-y overflow-hidden rounded-xl border">
              {groups.map((group) => (
                <Collapsible
                  key={group.key}
                  level="group"
                  title={group.title}
                  count={count(group.entries.length, group.total)}
                  lead={group.lead}
                  isOpen={isOpen(group.key)}
                  onToggle={(isNowOpen) => toggle(group.key, isNowOpen)}
                >
                  <Rows
                    entries={group.entries}
                    limit={rowsOf(group, view.rows[group.key])}
                    hasPreviews={hasPreviews}
                    onMore={(rows) => setView((old) => ({ ...old, rows: { ...old.rows, [group.key]: rows } }))}
                    onOpen={(index) => setOpened({ group: group.key, index })}
                  />
                </Collapsible>
              ))}
            </div>
          </Collapsible>
        );
      })}

      <p className="text-sm text-muted-foreground">
        {/* The rest says it itself, when it is there. */}
        {sections[2]!.images === 0 && `${texts.noMarkerWarning} `}
        {words.signatureNote}
      </p>

      <Dialog open={position !== -1} onOpenChange={(isNowOpen) => !isNowOpen && setOpened(null)}>
        {group && position !== -1 && (
          <DialogContent title={page.imageDetails} finalFocus={() => document.getElementById(rowId(opened.index))}>
            <Viewed group={group} position={position} onGoTo={goTo} hasPreviews={hasPreviews} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function rowId(index: number): string {
  return `row-${index}`;
}

/** How many rows a group shows. One left over is not worth a button. */
function rowsOf({ entries }: Group, asked = FIRST_ROWS): number {
  return entries.length <= asked + 1 ? entries.length : asked;
}

/** Closed, it still says how many images have each status, in words beside the bar. */
function OverviewPanel({ title, counts, children }: { readonly title: string; readonly counts: VariantProps['report']['counts']; readonly children: ReactNode }) {
  const texts = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const summary = DETECTED_STATUSES.filter((status) => counts.statuses[status] > 0).map(
    (status) => `${texts.statuses[status]}: ${texts.number(counts.statuses[status])}`,
  );
  return (
    <section className="rounded-xl border bg-card">
      <div className="relative grid gap-2 rounded-xl px-4 py-3 hover:bg-muted/60">
        <h3 className="text-sm font-semibold">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-describedby={isOpen ? undefined : id}
            onClick={() => setIsOpen(!isOpen)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left after:absolute after:inset-0"
          >
            {title}
            <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
          </button>
        </h3>
        {!isOpen && (
          <>
            <StatusBar statuses={counts.statuses} isThin />
            <p id={id} className="text-xs text-muted-foreground tabular-nums">
              {summary.join(' · ')}
            </p>
          </>
        )}
      </div>
      {isOpen && <div className="grid gap-x-8 gap-y-5 px-4 pt-1 pb-4 lg:grid-cols-[minmax(0,1fr)_17rem_17rem]">{children}</div>}
    </section>
  );
}

interface CollapsibleProps {
  readonly level: 'section' | 'group';
  /** Of the button, to go to it. */
  readonly id?: string;
  readonly title: ReactNode;
  readonly count: string;
  /** What it means and what to do: there also when it is closed. */
  readonly lead: string;
  readonly isOpen: boolean;
  /** Null when there is nothing to open. */
  readonly onToggle: ((isOpen: boolean) => void) | null;
  readonly children: ReactNode;
}

function Collapsible({ level, id, title, count, lead, isOpen, onToggle, children }: CollapsibleProps) {
  const leadId = useId();
  const isSection = level === 'section';
  const Heading = isSection ? 'h3' : 'h4';
  const name = (
    <span>
      {title} <span className="font-normal whitespace-nowrap tabular-nums">({count})</span>
    </span>
  );
  return (
    <section className={isSection ? 'grid gap-2' : ''}>
      <div className={classNames('relative', isSection ? '-mx-2 rounded-lg px-2 py-1' : 'px-4 py-2.5', !isSection && isOpen && 'border-b bg-card', onToggle !== null && 'hover:bg-muted/60')}>
        <Heading className={isSection ? 'text-lg font-semibold tracking-tight' : 'text-sm font-semibold'}>
          {onToggle ? (
            // The whole head can be clicked, but only the title names the button.
            <button
              type="button"
              id={id}
              aria-expanded={isOpen}
              aria-describedby={leadId}
              onClick={() => onToggle(!isOpen)}
              className="flex w-full scroll-mt-4 cursor-pointer items-center justify-between gap-2 rounded-sm text-left after:absolute after:inset-0"
            >
              {name}
              <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
            </button>
          ) : (
            name
          )}
        </Heading>
        <p id={leadId} className="pr-6 text-sm text-muted-foreground">
          {lead}
        </p>
      </div>
      {isOpen && children}
    </section>
  );
}

interface RowsProps {
  readonly entries: readonly Entry[];
  readonly limit: number;
  readonly hasPreviews: boolean;
  readonly onMore: (rows: number) => void;
  readonly onOpen: (index: number) => void;
}

function Rows({ entries, limit, hasPreviews, onMore, onOpen }: RowsProps) {
  const texts = useTexts();
  const words = useWords();
  const more = Math.min(MORE_ROWS, entries.length - limit);
  return (
    <>
      <ul role="list" className="divide-y">
        {entries.slice(0, limit).map(({ index, result, file, name, folder }) => (
          <li key={index}>
            <button
              type="button"
              id={rowId(index)}
              aria-haspopup="dialog"
              onClick={() => onOpen(index)}
              // Outlined also when a mouse closed the dialog, to find the row again.
              className="group/row flex w-full scroll-my-16 cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm hover:bg-muted/60 focus:outline-2 focus:-outline-offset-2 focus:outline-ring"
            >
              {hasPreviews && <Picture file={file} name={name} className="h-12 w-16 shrink-0 rounded-md" />}
              <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-2 sm:items-center">
                <span className="grid min-w-0">
                  <FileName name={name} className="truncate pb-0.5 font-medium underline decoration-input underline-offset-3 group-hover/row:decoration-foreground" />
                  <FileName name={folder || words.noFolder} className="truncate text-xs text-muted-foreground" />
                </span>
                <span className="min-w-0 max-sm:text-xs">
                  {declaresAi(result) && <StatusLabel status={result.status} />}
                  <span className="block text-xs text-muted-foreground">{reasonOf(texts, words, result)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <div className="border-t px-4 py-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const next = entries[limit];
              flushSync(() => onMore(limit + MORE_ROWS));
              // The button moves far down, or goes away.
              if (next) document.getElementById(rowId(next.index))?.focus({ preventScroll: true });
            }}
          >
            {words.showMore(texts.number(more))}
          </Button>
        </div>
      )}
    </>
  );
}

interface ViewedProps {
  readonly group: Group;
  readonly position: number;
  readonly onGoTo: (position: number) => void;
  readonly hasPreviews: boolean;
}

/** One image of a group, and the way to those beside it. */
function Viewed({ group: { title, entries }, position, onGoTo, hasPreviews }: ViewedProps) {
  const { number } = useTexts();
  const words = useWords();
  const top = useRef<HTMLDivElement>(null);
  const entry = entries[position]!;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (by === undefined) return;
      event.preventDefault();
      onGoTo(position + by);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
  // Another image is read from its start.
  useEffect(() => {
    const dialog = top.current?.closest('[role=dialog]');
    if (dialog) dialog.scrollTop = 0;
  }, [entry]);

  return (
    <div ref={top}>
      {/* Under the dialog's own bar, which is as high as this is far from the top. */}
      <div className="sticky top-[57px] z-1 -mx-4 -mt-4 mb-3 flex items-center justify-between gap-4 border-b bg-popover px-4 py-2 sm:-mx-6 sm:px-6">
        <p aria-live="polite" className="grid min-w-0">
          <FileName name={entry.name} className="truncate font-medium" />
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {title} · {words.mix.of(number(position + 1), number(entries.length))}
          </span>
        </p>
        <span className="flex shrink-0 gap-2">
          {([[-1, words.previousImage, 'rotate-90'], [1, words.nextImage, '-rotate-90']] as const).map(([by, label, turn]) => (
            <Button key={by} size="sm" variant="outline" aria-label={label} title={label} aria-disabled={!entries[position + by]} onClick={() => onGoTo(position + by)}>
              <ChevronIcon className={turn} />
            </Button>
          ))}
        </span>
      </div>
      {hasPreviews && <Picture key={entry.index} file={entry.file} name={entry.name} isWhole className="mb-3 h-48 rounded-lg border sm:h-64" />}
      <ImageDetails path={entry.image.path} result={entry.result} />
    </div>
  );
}
