// PROTOTYPE, throwaway: variant C, "Lista e dettaglio". Two panes, as in a mail program; no dialog.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { DetectedStatus } from '@imprinta/core';
import { DETECTED_STATUSES, isC2paOnline } from '@imprinta/report';
import { ImageDetails } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import { ChevronIcon } from '../ui/icons.tsx';
import { NativeSelect } from '../ui/native-select.tsx';
import { FileName, Picture, ReportFrame, useWindow, type VariantProps } from './common.tsx';
import { reasonOf } from './entries.ts';
import { useWords } from './words.ts';

const ROW = 68;

export function VariantC(props: VariantProps) {
  return (
    <ReportFrame {...props}>
      <TwoPanes {...props} />
    </ReportFrame>
  );
}

function TwoPanes({ report: { counts }, entries }: VariantProps) {
  const texts = useTexts();
  const words = useWords();
  const { page, number } = texts;
  const [status, setStatus] = useState<DetectedStatus | 'online' | ''>('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(0);
  /** On a phone, whether the detail has taken the place of the list. */
  const [isOpen, setIsOpen] = useState(false);
  const detail = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  const chosen = useMemo(() => {
    const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter(({ result, folder, name }) => {
      if (status === 'online' ? !isC2paOnline(result) : status !== '' && result.status !== status) return false;
      const path = `${folder}/${name}`.toLocaleLowerCase();
      return words.every((word) => path.includes(word));
    });
  }, [entries, status, search]);
  // An image left out by the filters gives its place to the first one.
  const position = Math.max(0, chosen.findIndex(({ index }) => index === selected));
  const entry = chosen[position];
  const { box, onScroll, first, last, before, after } = useWindow(chosen.length, ROW);

  // The back gesture of a phone goes back to the list, and does not leave the page.
  useEffect(() => {
    const onPopState = () => setIsOpen(false);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => {
    if (isOpen) title.current?.focus();
    else if (document.activeElement === document.body && matchMedia('(width < 64rem)').matches) box.current?.focus();
  }, [isOpen, box]);
  useEffect(() => {
    if (detail.current) detail.current.scrollTop = 0;
  }, [entry]);

  const goTo = (next: number) => {
    const target = chosen[Math.min(Math.max(next, 0), chosen.length - 1)];
    if (!target) return;
    setSelected(target.index);
    const top = chosen.indexOf(target) * ROW;
    const list = box.current;
    if (!list) return;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + ROW > list.scrollTop + list.clientHeight) list.scrollTop = top + ROW - list.clientHeight;
  };
  const open = () => {
    if (!matchMedia('(width < 64rem)').matches) return;
    history.pushState(null, '');
    setIsOpen(true);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const rows = Math.floor((box.current?.clientHeight ?? 0) / ROW);
    const next = { ArrowDown: position + 1, ArrowUp: position - 1, PageDown: position + rows, PageUp: position - rows, Home: 0, End: chosen.length - 1 }[event.key];
    if (event.key === 'Enter') open();
    if (next === undefined) return;
    event.preventDefault();
    goTo(next);
  };

  return (
    <div className="grid gap-4 lg:h-[max(34rem,calc(100dvh-5rem))] lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-0 lg:overflow-hidden lg:rounded-xl lg:border">
      <div className={classNames('flex min-h-0 flex-col max-lg:rounded-xl max-lg:border lg:border-r', isOpen && 'max-lg:hidden')}>
        <div className="grid justify-items-start gap-2 border-b p-3">
          <input
            type="search"
            aria-label={words.search}
            placeholder={words.search}
            value={search}
            onChange={({ target }) => setSearch(target.value)}
            className="h-8 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground"
          />
          <NativeSelect aria-label={page.status} value={status} onChange={({ target }) => setStatus(target.value as typeof status)}>
            <option value="">
              {page.allImages} ({number(entries.length)})
            </option>
            {DETECTED_STATUSES.map((value) => (
              <option key={value} value={value}>
                {texts.statuses[value]} ({number(counts.statuses[value])})
              </option>
            ))}
            <option value="online">
              {page.onlineOnly} ({number(counts.c2paOnline)})
            </option>
          </NativeSelect>
          <p role="status" className="text-xs text-muted-foreground tabular-nums">
            {chosen.length === 0 ? page.noneWithFilters : words.shown(number(chosen.length), number(entries.length))}
          </p>
        </div>
        <div
          ref={box}
          role="listbox"
          tabIndex={0}
          aria-label={page.images}
          aria-activedescendant={entry && `image-${entry.index}`}
          onScroll={onScroll}
          onKeyDown={onKeyDown}
          className="group/list min-h-0 flex-1 overflow-y-auto outline-none max-lg:max-h-[calc(100dvh-12rem)] focus-visible:inset-ring-2 focus-visible:inset-ring-ring"
        >
          <div role="presentation" style={{ height: before }} />
          {chosen.slice(first, last).map((item, offset) => (
            <div
              key={item.index}
              id={`image-${item.index}`}
              role="option"
              aria-selected={item === entry}
              aria-setsize={chosen.length}
              aria-posinset={first + offset + 1}
              onClick={() => {
                setSelected(item.index);
                open();
              }}
              style={{ height: ROW }}
              className="flex cursor-pointer items-center gap-3 border-b border-l-4 border-l-transparent px-2.5 text-sm hover:bg-muted/60 lg:aria-selected:border-l-foreground lg:aria-selected:bg-muted"
            >
              <Picture file={item.file} name={item.name} className="size-12 shrink-0 rounded-md" />
              <span className="grid min-w-0 flex-1 text-xs">
                <FileName name={item.name} className="truncate text-sm font-medium" />
                <span className="truncate">
                  <StatusLabel status={item.result.status} />
                </span>
                <FileName name={item.folder || words.noFolder} className="truncate text-muted-foreground" />
              </span>
            </div>
          ))}
          <div role="presentation" style={{ height: after }} />
        </div>
        <p className="border-t px-3 py-2 text-xs">{texts.noMarkerWarning}</p>
      </div>

      <div ref={detail} className={classNames('min-w-0 overflow-y-auto max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:bg-background max-lg:p-4 max-lg:pb-20', !isOpen && 'max-lg:hidden')}>
        {entry ? (
          <article aria-labelledby="chosen" className="text-sm lg:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <Button size="sm" variant="outline" className="lg:hidden" onClick={() => history.back()}>
                <ChevronIcon className="rotate-90" />
                {words.backToList}
              </Button>
              <span className="text-muted-foreground tabular-nums max-lg:sr-only">{`${number(position + 1)} / ${number(chosen.length)}`}</span>
              <span className="flex gap-2">
                {([[-1, words.previousImage, 'rotate-180'], [1, words.nextImage, '']] as const).map(([by, label, turn]) => {
                  const isEnd = !chosen[position + by];
                  return (
                    <Button key={by} size="sm" variant="outline" aria-label={label} title={label} aria-disabled={isEnd} onClick={() => goTo(position + by)}>
                      <ChevronIcon className={turn} />
                    </Button>
                  );
                })}
              </span>
            </div>
            <Picture key={entry.index} file={entry.file} name={entry.name} isWhole className="h-56 rounded-lg border sm:h-80" />
            <h3 ref={title} id="chosen" tabIndex={-1} className="mt-4 text-lg font-semibold wrap-anywhere outline-none">
              <FileName name={entry.name} />
            </h3>
            <p className="mt-1 mb-4 flex flex-wrap gap-x-2 text-base">
              <span className="font-medium">
                <StatusLabel status={entry.result.status} />
              </span>
              <span className="text-muted-foreground">{reasonOf(texts, words, entry.result)}</span>
            </p>
            <div className="border-t pt-3">
              <ImageDetails path={entry.image.path} result={entry.result} />
            </div>
          </article>
        ) : (
          <p className="p-6 text-sm text-muted-foreground">{page.noneWithFilters}</p>
        )}
      </div>
    </div>
  );
}
