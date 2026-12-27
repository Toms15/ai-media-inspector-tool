// PROTOTYPE, throwaway: variant D, "Priorità". Groups by what a person has to do, each saying what it means; no table.
import { useMemo, useState, type ReactNode } from 'react';
import { isC2paOnline, type Texts } from '@imprinta/report';
import { ImageDetails } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { ChevronIcon } from '../ui/icons.tsx';
import { FileName, Picture, ReportFrame, type VariantProps } from './common.tsx';
import { declaresAi, groupSignals, reasonOf, type Entry } from './entries.ts';
import { useWords, type Words } from './words.ts';

export interface Group {
  readonly key: string;
  readonly title: ReactNode;
  /** What it means, and what to do. */
  readonly lead: string;
  readonly entries: readonly Entry[];
}

export function VariantD(props: VariantProps) {
  return (
    <ReportFrame {...props}>
      <Priorities entries={props.entries} />
    </ReportFrame>
  );
}

/** Each image is in one place only: the first whose advice matters most for it. */
function sort(entries: readonly Entry[]) {
  const look: Record<'review' | 'online' | 'incomplete' | 'error', Entry[]> = { review: [], online: [], incomplete: [], error: [] };
  const declared: Entry[] = [];
  const rest: Record<'no_marker' | 'unsupported', Entry[]> = { no_marker: [], unsupported: [] };
  for (const entry of entries) {
    const { result } = entry;
    if (declaresAi(result)) declared.push(entry);
    else if (result.status === 'review') look.review.push(entry);
    else if (result.status === 'error') look.error.push(entry);
    else if (result.status === 'unsupported') rest.unsupported.push(entry);
    else if (isC2paOnline(result)) look.online.push(entry);
    else if (!result.c2pa.readable || result.skipped_text.length > 0) look.incomplete.push(entry);
    else rest.no_marker.push(entry);
  }
  return { look, declared, rest };
}

/** By the AI tools named; where none is, by what declares AI. The largest first, those with a name before the others. */
function groupsOfDeclared(entries: readonly Entry[], texts: Texts, { priority }: Words): Group[] {
  const named = new Map<string, Entry[]>();
  const unnamed = { c2pa: [] as Entry[], iptc: [] as Entry[], aigc: [] as Entry[], parameters: [] as Entry[] };
  for (const entry of entries) {
    const { ai_tools: tools } = entry.result;
    if (tools.length > 0) {
      const key = tools.join(' + ');
      if (!named.has(key)) named.set(key, []);
      named.get(key)!.push(entry);
      continue;
    }
    const { deciding } = groupSignals(entry.result);
    if (deciding?.container === 'c2pa') unnamed.c2pa.push(entry);
    else if (deciding?.kind === 'aigc_label') unnamed.aigc.push(entry);
    else if (deciding?.kind === 'generation_parameters') unnamed.parameters.push(entry);
    else unnamed.iptc.push(entry);
  }
  const groups: Group[] = [...named]
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([key, entries]) => ({
      key,
      title: <span translate="no">{key}</span>,
      lead: key.includes(' + ') ? priority.severalNamed : priority.named,
      entries,
    }));
  groups.push(
    { key: 'c2pa', title: priority.unnamedC2pa, lead: priority.unnamedC2paLead, entries: unnamed.c2pa },
    { key: 'iptc', title: priority.unnamedIptc, lead: priority.unnamedIptcLead, entries: unnamed.iptc },
    { key: 'parameters', title: priority.unnamedParameters, lead: priority.unnamedParametersLead, entries: unnamed.parameters },
    { key: 'aigc', title: priority.unnamedAigc, lead: priority.unnamedAigcLead, entries: unnamed.aigc },
  );
  return groups.filter(({ entries }) => entries.length > 0);
}

/** All the groups, in the order of the page, without the empty ones. */
export function prioritiesOf(entries: readonly Entry[], texts: Texts, words: Words) {
  const { statuses } = texts;
  const { priority } = words;
  const { look, declared, rest } = sort(entries);
  const toLook: Group[] = [
    { key: 'review', title: statuses.review, lead: priority.review, entries: look.review },
    { key: 'online', title: priority.onlineTitle, lead: priority.online, entries: look.online },
    { key: 'incomplete', title: priority.incompleteTitle, lead: priority.incomplete, entries: look.incomplete },
    { key: 'error', title: statuses.error, lead: priority.error, entries: look.error },
  ].filter(({ entries }) => entries.length > 0);
  const others: Group[] = [
    { key: 'no_marker', title: statuses.no_marker, lead: priority.noMarkerLead, entries: rest.no_marker },
    { key: 'unsupported', title: statuses.unsupported, lead: priority.unsupportedLead, entries: rest.unsupported },
  ].filter(({ entries }) => entries.length > 0);
  return { look: toLook, declared: groupsOfDeclared(declared, texts, words), rest: others };
}

function Priorities({ entries }: { readonly entries: readonly Entry[] }) {
  const texts = useTexts();
  const words = useWords();
  const { number } = texts;
  const { priority } = words;
  const { look: toLook, declared: origins, rest: others } = useMemo(() => prioritiesOf(entries, texts, words), [entries, texts, words]);

  const sum = (groups: readonly Group[]) => groups.reduce((total, { entries }) => total + entries.length, 0);
  const sections = [
    { id: 'look', title: priority.look, images: sum(toLook) },
    { id: 'declared', title: priority.declares, images: sum(origins) },
    { id: 'rest', title: priority.rest, images: sum(others) },
  ];
  return (
    <div className="grid gap-8">
      <nav aria-label={texts.page.report} className="grid grid-cols-3 gap-2 sm:gap-3">
        {sections.map(({ id, title, images }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(event) => {
              // Not a navigation: only a way down the page.
              event.preventDefault();
              document.getElementById(id)?.focus();
              document.getElementById(id)?.scrollIntoView();
            }}
            className="grid content-start rounded-xl border bg-card p-3 hover:border-input sm:px-4"
          >
            <span className="text-2xl font-semibold tabular-nums sm:text-3xl">{number(images)}</span>
            <span className="text-sm underline decoration-input underline-offset-3">{title}</span>
          </a>
        ))}
      </nav>

      <section aria-labelledby="look" className="grid gap-4">
        <SectionTitle id="look" title={priority.look} lead={toLook.length > 0 ? priority.lookLead : priority.nothingToLook} />
        {toLook.map(({ key, ...group }) => (
          <OpenGroup key={key} {...group} />
        ))}
      </section>

      <section aria-labelledby="declared" className="grid gap-4">
        <SectionTitle id="declared" title={priority.declares} lead={origins.length > 0 ? priority.declaresLead : priority.noneDeclares} />
        <div className="grid grid-flow-dense items-start gap-3 md:grid-cols-2">
          {origins.map(({ key, ...group }) => (
            <OriginCard key={key} {...group} />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{words.signatureNote}</p>
      </section>

      <section aria-labelledby="rest" className="grid gap-4">
        <SectionTitle id="rest" title={priority.rest} lead={`${priority.restLead} ${texts.noMarkerWarning}`} />
        <div className="grid gap-2">
          {others.map(({ key, title, lead, entries }) => (
            <Disclosure key={key} title={title} images={entries.length}>
              <p className="px-4 pb-2 text-sm">{lead}</p>
              <Images entries={entries} />
            </Disclosure>
          ))}
        </div>
      </section>
    </div>
  );
}

function SectionTitle({ id, title, lead }: { readonly id: string; readonly title: string; readonly lead: string }) {
  return (
    <div>
      <h3 id={id} tabIndex={-1} className="scroll-mt-4 text-lg font-semibold tracking-tight">
        {title}
      </h3>
      <p className="text-sm">{lead}</p>
    </div>
  );
}

function OpenGroup({ title, lead, entries }: Omit<Group, 'key'>) {
  const { number } = useTexts();
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="border-b bg-card px-4 py-3">
        <h4 className="font-semibold">
          {title} <span className="font-normal tabular-nums">({number(entries.length)})</span>
        </h4>
        <p className="text-sm">{lead}</p>
      </div>
      <Images entries={entries} />
    </div>
  );
}

/** One origin, with a few of its pictures; the images are a click away. */
function OriginCard({ title, lead, entries }: Omit<Group, 'key'>) {
  const { statuses, number } = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  const generated = entries.filter(({ result }) => result.status === 'generated').length;
  const parts = [
    generated > 0 && `${statuses.generated}: ${number(generated)}`,
    generated < entries.length && `${statuses.edited}: ${number(entries.length - generated)}`,
  ];
  return (
    <div className={isOpen ? 'overflow-hidden rounded-xl border md:col-span-2' : 'overflow-hidden rounded-xl border'}>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="grid w-full cursor-pointer gap-2 bg-card p-4 text-left hover:bg-muted/60 focus-visible:-outline-offset-2">
        <span className="flex items-center justify-between gap-2 font-semibold">
          <span>
            {title} <span className="font-normal tabular-nums">({number(entries.length)})</span>
          </span>
          <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
        </span>
        <span className="text-sm">{lead}</span>
        <span className="text-xs text-muted-foreground">{parts.filter(Boolean).join(' · ')}</span>
        {!isOpen && (
          <span className="grid grid-cols-4 gap-1.5">
            {entries.slice(0, 4).map((entry) => (
              <Picture key={entry.index} file={entry.file} name={entry.name} className="aspect-4/3 rounded-md" />
            ))}
          </span>
        )}
      </button>
      {isOpen && (
        <div className="border-t">
          <Images entries={entries} />
        </div>
      )}
    </div>
  );
}

function Disclosure({ title, images, children }: { readonly title: ReactNode; readonly images: number; readonly children: ReactNode }) {
  const { number } = useTexts();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border">
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left font-semibold hover:bg-muted/60 focus-visible:-outline-offset-2">
        <span>
          {title} <span className="font-normal tabular-nums">({number(images)})</span>
        </span>
        <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
      </button>
      {isOpen && children}
    </div>
  );
}

const FIRST = 5;
const STEP = 50;

function Images({ entries }: { readonly entries: readonly Entry[] }) {
  const { number } = useTexts();
  const words = useWords();
  const [limit, setLimit] = useState(FIRST);
  // One more is not worth a button.
  const shown = entries.length <= limit + 1 ? entries : entries.slice(0, limit);
  return (
    <>
      <ul role="list" className="divide-y">
        {shown.map((entry) => (
          <Item key={entry.index} entry={entry} />
        ))}
      </ul>
      {shown.length < entries.length && (
        <div className="border-t p-3">
          <Button size="sm" variant="outline" onClick={() => setLimit(limit + STEP)}>
            {words.showMore(number(Math.min(STEP, entries.length - shown.length)))}
          </Button>
        </div>
      )}
    </>
  );
}

/** An image, that opens in its place. */
function Item({ entry }: { readonly entry: Entry }) {
  const texts = useTexts();
  const words = useWords();
  const [isOpen, setIsOpen] = useState(false);
  const { result, file, name, folder } = entry;
  return (
    <li>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-sm hover:bg-muted/60 focus-visible:-outline-offset-2">
        <Picture file={file} name={name} className="h-12 w-16 shrink-0 rounded-md" />
        <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-2 sm:items-center">
          <span className="grid min-w-0">
            <FileName name={name} className="truncate font-medium" />
            <FileName name={folder || words.noFolder} className="truncate text-xs text-muted-foreground" />
          </span>
          <span className="min-w-0 max-sm:text-xs">
            {declaresAi(result) && <StatusLabel status={result.status} />}
            <span className="block text-xs text-muted-foreground">{reasonOf(texts, words, result)}</span>
          </span>
        </span>
        <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
      </button>
      {isOpen && (
        <div className="grid gap-4 border-t bg-card px-4 py-4 text-sm md:grid-cols-[16rem_minmax(0,1fr)]">
          <Picture file={file} name={name} isWhole className="h-48 rounded-md" />
          <div className="min-w-0">
            <ImageDetails path={entry.image.path} result={result} />
          </div>
        </div>
      )}
    </li>
  );
}
