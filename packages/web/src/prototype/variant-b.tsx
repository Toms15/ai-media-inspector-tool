// PROTOTYPE, throwaway: variant B, "Galleria". Thumbnails first; the details in a panel beside them, only when asked for.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { DetectedStatus } from '@imprinta/core';
import { combinationOf, DETECTED_STATUSES, isC2paOnline, PROVENANCE_COMBINATIONS, topTools } from '@imprinta/report';
import { ImageDetails } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { CloseIcon } from '../ui/icons.tsx';
import { NativeSelect } from '../ui/native-select.tsx';
import { Chip, FileName, Picture, ReportFrame, type VariantProps } from './common.tsx';
import type { Entry } from './entries.ts';
import { useWords } from './words.ts';

const STEP = 60;

export function VariantB(props: VariantProps) {
  return (
    <ReportFrame {...props}>
      <Gallery {...props} />
    </ReportFrame>
  );
}

function Gallery({ report: { counts }, entries }: VariantProps) {
  const texts = useTexts();
  const words = useWords();
  const { page, number } = texts;
  const [status, setStatus] = useState<DetectedStatus | null>(null);
  const [metadata, setMetadata] = useState('');
  const [tool, setTool] = useState('');
  const [limit, setLimit] = useState(STEP);
  const [opened, setOpened] = useState<Entry | null>(null);
  const [current, setCurrent] = useState(0);
  const grid = useRef<HTMLUListElement>(null);
  const panel = useRef<HTMLHeadingElement>(null);

  const chosen = useMemo(
    () =>
      entries.filter(
        ({ result }) =>
          (status === null || result.status === status) &&
          (metadata === '' || (metadata === 'online' ? isC2paOnline(result) : combinationOf(result) === metadata)) &&
          (tool === '' || result.ai_tools.includes(tool)),
      ),
    [entries, status, metadata, tool],
  );
  const shown = chosen.slice(0, limit);
  const filter = (change: () => void) => {
    change();
    setLimit(STEP);
    setCurrent(0);
  };

  useEffect(() => {
    if (!opened) return;
    panel.current?.focus({ preventScroll: true });
    // The panel takes room from the grid, and the image chosen could be moved out of sight.
    grid.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [opened]);

  const tiles = () => grid.current?.querySelectorAll<HTMLButtonElement>('button') ?? [];
  const close = () => {
    const index = opened ? shown.indexOf(opened) : -1;
    setOpened(null);
    if (index !== -1) tiles()[index]?.focus();
  };

  /** One tile alone is reached with Tab; the arrows move among them. */
  const onKeyDown = (event: KeyboardEvent) => {
    const all = [...tiles()];
    const from = all.indexOf(document.activeElement as HTMLButtonElement);
    if (from === -1) return;
    const columns = all.filter((tile) => tile.offsetTop === all[0]!.offsetTop).length;
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    const next = all[from + by];
    if (!next) return;
    setCurrent(from + by);
    next.focus();
  };

  return (
    <>
      <div className="grid gap-2 border-y py-3">
        <div role="group" aria-label={texts.imagesByStatus} className="flex items-center gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 sm:flex-wrap">
          <Chip isOn={status === null} onClick={() => filter(() => setStatus(null))} images={entries.length}>
            {page.allImages}
          </Chip>
          {DETECTED_STATUSES.filter((value) => counts.statuses[value] > 0).map((value) => (
            <Chip key={value} isOn={status === value} onClick={() => filter(() => setStatus(value))} images={counts.statuses[value]}>
              <StatusLabel status={value} />
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect aria-label={words.metadata} value={metadata} onChange={({ target }) => filter(() => setMetadata(target.value))}>
            <option value="">{words.anyMetadata}</option>
            {PROVENANCE_COMBINATIONS.map((value) => (
              <option key={value} value={value}>
                {texts.provenanceCounts.combinations[value]} ({number(counts.provenance[value])})
              </option>
            ))}
            <option value="online">
              {page.onlineOnly} ({number(counts.c2paOnline)})
            </option>
          </NativeSelect>
          {counts.tools.size > 0 && (
            <NativeSelect aria-label={words.tool} value={tool} onChange={({ target }) => filter(() => setTool(target.value))}>
              <option value="">{words.anyTool}</option>
              {topTools(counts).map(([name, images]) => (
                <option key={name} value={name}>
                  {name} ({number(images)})
                </option>
              ))}
            </NativeSelect>
          )}
          <p role="status" className="ml-auto text-sm font-medium tabular-nums">
            {chosen.length === 0 ? page.noneWithFilters : words.shown(number(shown.length), number(chosen.length))}
          </p>
        </div>
      </div>
      <p className="text-sm">{texts.noMarkerWarning}</p>

      <div className={opened ? 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_25rem]' : ''}>
        <div className="grid gap-4">
          <ul
            ref={grid}
            role="list"
            aria-label={page.images}
            data-uses-arrows
            onKeyDown={onKeyDown}
            className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
          >
            {shown.map((entry, index) => (
              <li key={entry.index} className="min-w-0">
                <button
                  type="button"
                  tabIndex={index === current ? 0 : -1}
                  aria-current={entry === opened || undefined}
                  onClick={() => {
                    setCurrent(index);
                    setOpened(entry);
                  }}
                  className="group block w-full cursor-pointer overflow-hidden rounded-lg border text-left hover:border-input aria-current:border-foreground aria-current:ring-2 aria-current:ring-foreground"
                >
                  <span className="relative block">
                    <Picture file={entry.file} name={entry.name} className="aspect-4/3" />
                    <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] rounded-md border bg-background px-1.5 py-0.5 text-xs font-medium">
                      <StatusLabel status={entry.result.status} />
                      {isC2paOnline(entry.result) && <span className="block text-muted-foreground">{page.onlineOnly}</span>}
                    </span>
                  </span>
                  <FileName name={entry.name} className="block truncate px-2 pt-1.5 text-sm" />
                  <span translate="no" className="block truncate px-2 pb-1.5 text-xs text-muted-foreground">
                    {entry.result.ai_tools.join(', ') || entry.folder.split('/').at(-1) || '\u00a0'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {shown.length < chosen.length && (
            <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + STEP)}>
              {words.showMore(number(Math.min(STEP, chosen.length - shown.length)))}
            </Button>
          )}
        </div>
        {opened && (
          <aside
            aria-labelledby="panel"
            onKeyDown={(event) => event.key === 'Escape' && close()}
            className="overflow-y-auto overscroll-contain border bg-popover text-sm max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:bottom-0 max-lg:z-40 max-lg:rounded-t-xl max-lg:pb-20 max-lg:shadow-[0_0_0_100vmax_rgb(0_0_0/0.5)] lg:sticky lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:rounded-xl"
          >
            <div className="sticky top-0 z-1 flex items-start justify-between gap-3 border-b bg-popover px-4 py-2.5">
              <h3 ref={panel} id="panel" tabIndex={-1} className="py-1 font-semibold wrap-anywhere outline-none">
                <FileName name={opened.name} />
              </h3>
              <Button size="sm" variant="outline" onClick={close}>
                <CloseIcon />
                {page.close}
              </Button>
            </div>
            <Picture key={opened.index} file={opened.file} name={opened.name} isWhole className="h-60" />
            {/* The labels above their values: there is no room beside. */}
            <div className="px-4 py-3 [&_dl>div]:sm:block">
              <ImageDetails path={opened.image.path} result={opened.result} />
            </div>
          </aside>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{words.signatureNote}</p>
    </>
  );
}
