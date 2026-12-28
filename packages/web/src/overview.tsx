import { useId, useState, type ReactNode } from 'react';
import { cn } from 'cn';
import { ChevronDownIcon } from 'lucide-react';
import { DETECTED_STATUSES, toolsByImages, type Counts, type ProvenanceCombination } from '@imprinta/report';
import { provenanceName, type Filters, type ProvenanceChoice } from './filters.ts';
import { useTexts } from './language.ts';
import { StatusBar } from './status-bar.tsx';
import { StatusLabel } from './status-label.tsx';
import { Button } from './ui/button.tsx';
import { Card } from './ui/card.tsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible.tsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table.tsx';
import { Toggle } from './ui/toggle.tsx';

interface OverviewProps {
  readonly counts: Counts;
  readonly total: number;
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
}

/**
 * The figures of the whole Report, whatever the filters, since it is here that
 * they are chosen. Closed, it still says how many images have each status.
 */
export function Overview({ counts, total, filters, onChange }: OverviewProps) {
  const texts = useTexts();
  const { page, number, statuses } = texts;
  const [isOpen, setIsOpen] = useState(false);
  const summary = useId();

  /** Chooses a figure, or lets it go when it is the chosen one. */
  const toggle = <Key extends keyof Filters>(key: Key, value: Filters[Key]) =>
    onChange({ ...filters, [key]: filters[key] === value ? null : value });

  return (
    <Card className="gap-0 py-1.5">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className="relative px-1.5">
          <h3>
            {/* The whole head can be clicked, but only the title names the button. Pressed, it does not move, or what covers the head would. */}
            <CollapsibleTrigger
              aria-describedby={isOpen ? undefined : summary}
              render={<Button variant="ghost" />}
              className="group w-full justify-between text-left after:absolute after:inset-0 active:not-aria-[haspopup]:translate-none"
            >
              {page.allImagesData(number(total))}
              <ChevronDownIcon className="text-muted-foreground group-aria-expanded:rotate-180" />
            </CollapsibleTrigger>
          </h3>
          {!isOpen && (
            <div className="grid gap-2 px-2.5 pt-1 pb-1.5">
              <StatusBar statuses={counts.statuses} isThin />
              <p id={summary} className="text-xs text-muted-foreground tabular-nums">
                {DETECTED_STATUSES.map((status) => `${statuses[status]}: ${number(counts.statuses[status])}`).join(' · ')}
              </p>
            </div>
          )}
        </div>
        <CollapsibleContent className="grid gap-5 px-4 pt-2 pb-2.5 max-[16rem]:px-2">
          <Figure title={texts.imagesByStatus} note={texts.noMarkerWarning}>
            <StatusBar statuses={counts.statuses} onChoose={(status) => toggle('status', status)} />
            <div className="mt-3 flex flex-wrap gap-2">
              {DETECTED_STATUSES.map((status) => (
                <FigureToggle key={status} isOn={filters.status === status} images={counts.statuses[status]} onToggle={() => toggle('status', status)}>
                  <StatusLabel status={status} />
                </FigureToggle>
              ))}
            </div>
          </Figure>
          <div className="grid items-start gap-x-8 gap-y-5 border-t pt-4 md:grid-cols-2">
            <Figure title={texts.provenanceCounts.title} note={page.provenanceNote}>
              <Provenance counts={counts} total={total} chosen={filters.provenance} onChoose={(choice) => toggle('provenance', choice)} />
            </Figure>
            <Figure title={texts.toolCounts.title} note={counts.tools.size > 0 ? page.toolsNote : null}>
              <Tools counts={counts} chosen={filters.tool} onChoose={(tool) => toggle('tool', tool)} />
            </Figure>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function Figure({ title, note, children }: { readonly title: string; readonly note: string | null; readonly children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="mb-2 text-sm font-medium">{title}</h4>
      {children}
      {note !== null && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

interface FigureToggleProps {
  readonly isOn: boolean;
  readonly images: number;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}

function FigureToggle({ isOn, images, onToggle, children }: FigureToggleProps) {
  const { number } = useTexts();
  return (
    <Toggle
      variant="outline"
      pressed={isOn}
      onPressedChange={onToggle}
      className={cn('max-[20rem]:flex-wrap max-[20rem]:justify-start', images === 0 && 'text-muted-foreground')}
    >
      {children} <span className="tabular-nums">{number(images)}</span>
    </Toggle>
  );
}

interface ProvenanceProps {
  readonly counts: Counts;
  readonly total: number;
  readonly chosen: ProvenanceChoice | null;
  readonly onChoose: (choice: ProvenanceChoice) => void;
}

/** On a phone with the text at 200% there is room for little more than the words. */
const HEAD = 'max-[16rem]:px-1 max-[16rem]:text-xs';
/** With large text on a narrow screen, the name of a row goes over its two numbers. */
const ROW = 'max-[20rem]:grid max-[20rem]:grid-cols-2';
const ROW_HEAD = cn(HEAD, 'max-[20rem]:col-span-2 max-[20rem]:content-center');

/** IPTC across and C2PA down. Under them, what has no cell of its own. */
function Provenance({ counts, total, chosen, onChoose }: ProvenanceProps) {
  const texts = useTexts();
  const { number, page } = texts;
  const known = Object.values(counts.provenance).reduce((sum, images) => sum + images, 0);

  const cell = (combination: ProvenanceCombination) => {
    const images = number(counts.provenance[combination]);
    return (
      <TableCell>
        <Toggle
          variant="outline"
          pressed={chosen === combination}
          aria-label={`${provenanceName(texts, combination)}: ${images}`}
          title={provenanceName(texts, combination)}
          onPressedChange={() => onChoose(combination)}
          className="min-h-9 w-full text-sm tabular-nums max-[20rem]:px-0"
        >
          {images}
        </Toggle>
      </TableCell>
    );
  };
  const others = [
    ['unknown', total - known],
    ['c2pa_online', counts.c2paOnline],
  ] as const;
  return (
    <>
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className={ROW}>
            <td className="w-24 max-[20rem]:hidden" />
            <TableHead scope="col" className={HEAD}>IPTC: {page.yes}</TableHead>
            <TableHead scope="col" className={HEAD}>IPTC: {page.no}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow className={ROW}>
            <TableHead scope="row" className={ROW_HEAD}>C2PA: {page.yes}</TableHead>
            {cell('iptc_and_c2pa')}
            {cell('c2pa_only')}
          </TableRow>
          <TableRow className={ROW}>
            <TableHead scope="row" className={ROW_HEAD}>C2PA: {page.no}</TableHead>
            {cell('iptc_only')}
            {cell('neither')}
          </TableRow>
        </TableBody>
      </Table>
      <div className="mt-2 flex flex-wrap gap-2">
        {others.map(([choice, images]) => (
          <FigureToggle key={choice} isOn={chosen === choice} images={images} onToggle={() => onChoose(choice)}>
            {provenanceName(texts, choice)}
          </FigureToggle>
        ))}
      </div>
    </>
  );
}

/** More tools than these go in two columns: as many as are as high as the figure beside them. */
const ONE_COLUMN = 7;

interface ToolsProps {
  readonly counts: Counts;
  readonly chosen: string | null;
  readonly onChoose: (tool: string) => void;
}

/** Every AI tool mentioned. Their names come from the core's own list, so there is an end to them. */
function Tools({ counts, chosen, onChoose }: ToolsProps) {
  const { number, toolCounts } = useTexts();
  const tools = toolsByImages(counts);
  const most = tools[0]?.[1] ?? 0;
  const isLong = tools.length > ONE_COLUMN;
  if (tools.length === 0) return <p className="text-sm">{toolCounts.none}</p>;
  return (
    // Without a marker, WebKit calls it a list only if told so.
    <ul
      role="list"
      translate="no"
      // Down the first column and then the second, as they are read out.
      className={cn('-mx-2.5 grid gap-x-3 gap-y-0.5 max-[16rem]:mx-0', isLong && 'grid-flow-col grid-cols-2')}
      style={isLong ? { gridTemplateRows: `repeat(${Math.ceil(tools.length / 2)}, auto)` } : undefined}
    >
      {tools.map(([tool, images]) => (
        <li key={tool} className="min-w-0">
          <Toggle
            pressed={chosen === tool}
            onPressedChange={() => onChoose(tool)}
            className={cn(
              'grid w-full',
              // On a phone two columns leave no room for the bars: the numbers say the same.
              isLong ? 'grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto]',
            )}
          >
            <span className="wrap-anywhere">{tool}</span>
            <span aria-hidden="true" className={cn('h-2', isLong && 'max-sm:hidden')}>
              <span className="block h-full rounded-full bg-foreground/60" style={{ width: `${(images / most) * 100}%` }} />
            </span>
            <span className="tabular-nums">{number(images)}</span>
          </Toggle>
        </li>
      ))}
    </ul>
  );
}
