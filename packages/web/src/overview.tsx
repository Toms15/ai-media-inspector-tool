import { useId, useState, type ReactNode } from 'react';
import { DETECTED_STATUSES, toolsByImages, type Counts, type ProvenanceCombination } from '@imprinta/report';
import { provenanceName, type Filters, type ProvenanceChoice } from './filters.ts';
import { useTexts } from './language.ts';
import { StatusBar } from './status-bar.tsx';
import { StatusLabel } from './status-label.tsx';
import { classNames } from './ui/class-names.ts';
import { ChevronIcon } from './ui/icons.tsx';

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
    <section className="rounded-xl border bg-card">
      <div className="relative grid gap-2 rounded-xl px-4 py-3 hover:bg-muted/60">
        <h3 className="text-sm font-semibold">
          {/* The whole head can be clicked, but only the title names the button. */}
          <button
            type="button"
            aria-expanded={isOpen}
            aria-describedby={isOpen ? undefined : summary}
            onClick={() => setIsOpen(!isOpen)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left after:absolute after:inset-0"
          >
            {page.allImagesData(number(total))}
            <ChevronIcon className={isOpen ? 'rotate-180' : ''} />
          </button>
        </h3>
        {!isOpen && (
          <>
            <StatusBar statuses={counts.statuses} isThin />
            <p id={summary} className="text-xs text-muted-foreground tabular-nums">
              {DETECTED_STATUSES.map((status) => `${statuses[status]}: ${number(counts.statuses[status])}`).join(' · ')}
            </p>
          </>
        )}
      </div>
      {isOpen && (
        <div className="grid gap-5 px-4 pt-1 pb-4">
          <Figure title={texts.imagesByStatus} note={texts.noMarkerWarning}>
            <StatusBar statuses={counts.statuses} onChoose={(status) => toggle('status', status)} />
            <div className="mt-2 grid sm:-mx-2 sm:flex sm:flex-wrap sm:gap-x-3">
              {DETECTED_STATUSES.map((status) => (
                <FigureButton key={status} isOn={filters.status === status} images={counts.statuses[status]} onClick={() => toggle('status', status)}>
                  <StatusLabel status={status} />
                </FigureButton>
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
        </div>
      )}
    </section>
  );
}

function Figure({ title, note, children }: { readonly title: string; readonly note: string | null; readonly children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="mb-2 text-sm font-semibold">{title}</h4>
      {children}
      {note !== null && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

const PRESSED = 'aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-foreground aria-pressed:ring-inset';

interface FigureButtonProps {
  readonly isOn: boolean;
  readonly images: number;
  readonly onClick: () => void;
  readonly children: ReactNode;
}

function FigureButton({ isOn, images, onClick, children }: FigureButtonProps) {
  const { number } = useTexts();
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={classNames(
        'flex min-h-8 cursor-pointer items-center justify-between gap-3 rounded-md px-2 text-left text-sm hover:bg-muted',
        PRESSED,
        images === 0 && 'text-muted-foreground',
      )}
    >
      {children} <span className="tabular-nums">{number(images)}</span>
    </button>
  );
}

interface ProvenanceProps {
  readonly counts: Counts;
  readonly total: number;
  readonly chosen: ProvenanceChoice | null;
  readonly onChoose: (choice: ProvenanceChoice) => void;
}

/** IPTC across and C2PA down. Under them, what has no cell of its own. */
function Provenance({ counts, total, chosen, onChoose }: ProvenanceProps) {
  const texts = useTexts();
  const { number, page } = texts;
  const known = Object.values(counts.provenance).reduce((sum, images) => sum + images, 0);

  const cell = (combination: ProvenanceCombination) => {
    const images = number(counts.provenance[combination]);
    return (
      <td className="p-0.5">
        <button
          type="button"
          aria-pressed={chosen === combination}
          aria-label={`${provenanceName(texts, combination)}: ${images}`}
          title={provenanceName(texts, combination)}
          onClick={() => onChoose(combination)}
          className={classNames('h-10 w-full cursor-pointer rounded-md border bg-background tabular-nums hover:border-input', PRESSED)}
        >
          {images}
        </button>
      </td>
    );
  };
  const others = [
    ['unknown', total - known],
    ['c2pa_online', counts.c2paOnline],
  ] as const;
  const head = 'px-1 text-xs font-medium whitespace-nowrap';
  return (
    <>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <td className="w-16" />
            <th scope="col" className={head}>IPTC: {page.yes}</th>
            <th scope="col" className={head}>IPTC: {page.no}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={classNames(head, 'text-left')}>C2PA: {page.yes}</th>
            {cell('iptc_and_c2pa')}
            {cell('c2pa_only')}
          </tr>
          <tr>
            <th scope="row" className={classNames(head, 'text-left')}>C2PA: {page.no}</th>
            {cell('iptc_only')}
            {cell('neither')}
          </tr>
        </tbody>
      </table>
      <div className="mt-1 grid">
        {others.map(([choice, images]) => (
          <FigureButton key={choice} isOn={chosen === choice} images={images} onClick={() => onChoose(choice)}>
            {provenanceName(texts, choice)}
          </FigureButton>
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
      className={classNames('-mx-2 grid gap-x-3', isLong && 'grid-flow-col grid-cols-2')}
      style={isLong ? { gridTemplateRows: `repeat(${Math.ceil(tools.length / 2)}, auto)` } : undefined}
    >
      {tools.map(([tool, images]) => (
        <li key={tool} className="min-w-0">
          <button
            type="button"
            aria-pressed={chosen === tool}
            onClick={() => onChoose(tool)}
            className={classNames(
              'grid min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted',
              PRESSED,
              // On a phone two columns leave no room for the bars: the numbers say the same.
              isLong ? 'grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]' : 'grid-cols-[7.5rem_minmax(0,1fr)_auto]',
            )}
          >
            <span className="wrap-anywhere">{tool}</span>
            <span aria-hidden="true" className={classNames('h-2', isLong && 'max-sm:hidden')}>
              <span className="block h-full rounded-r-sm bg-foreground/60" style={{ width: `${(images / most) * 100}%` }} />
            </span>
            <span className="tabular-nums">{number(images)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
