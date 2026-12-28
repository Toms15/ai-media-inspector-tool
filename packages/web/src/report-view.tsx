import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DetectionResult } from '@imprinta/core';
import { groupImages, isC2paOnline, type Counts, type GroupId, type SectionId } from '@imprinta/report';
import { activeFilters, isChosen, NO_FILTERS, type Filters } from './filters.ts';
import { ImageDialog } from './image-dialog.tsx';
import { FIRST_ROWS, Group, Rows, Section, sectionId } from './image-groups.tsx';
import { useTexts } from './language.ts';
import { changeDetails, closeDetails, openDetails, usePlace } from './navigation.ts';
import { Overview } from './overview.tsx';
import { isFound, listedImages, wordsOf, type ShownGroup } from './report-images.ts';
import type { ScannedImage } from './scan.ts';
import { thumbnails } from './thumbnail.tsx';
import { Button } from './ui/button.tsx';
import { classNames } from './ui/class-names.ts';
import { CloseIcon } from './ui/icons.tsx';

const SECTIONS: readonly SectionId[] = ['look', 'declared', 'rest'];

/** With so few images on the page, every group is open. */
const FEW = 12;

/** What a person has asked for. */
interface View {
  readonly filters: Filters;
  readonly search: string;
  /** The groups opened or closed by hand, by their key. */
  readonly toggled: Readonly<Record<string, boolean>>;
  /** The rows asked for in a group, by its key, when more than the first. */
  readonly rows: Readonly<Record<string, number>>;
}

const FIRST_VIEW: View = { filters: NO_FILTERS, search: '', toggled: {}, rows: {} };

interface ReportViewProps {
  /** At least one. */
  readonly images: readonly ScannedImage[];
  readonly counts: Counts;
}

/** The images of a Report around what a person has to look at. */
export function ReportView({ images, counts }: ReportViewProps) {
  const texts = useTexts();
  const { number, page } = texts;
  const [view, setView] = useState(FIRST_VIEW);
  const { opened } = usePlace();
  const [lastOpened, setLastOpened] = useState(opened);
  const searchBox = useRef<HTMLInputElement>(null);
  const { filters, search } = view;
  useEffect(() => () => thumbnails.clear(), []);

  const all = useMemo(() => groupImages(listedImages(images)), [images]);
  const groups = useMemo(() => {
    const words = wordsOf(search);
    return all
      .map((group): ShownGroup => ({
        ...group,
        images: group.images.filter((image) => isChosen(filters, image.result) && isFound(words, image)),
        total: group.images.length,
      }))
      .filter((group) => group.images.length > 0);
  }, [all, filters, search]);

  const active = activeFilters(texts, filters);
  const isFiltered = active.length > 0 || search.trim() !== '';
  const shown = sum(groups.map((group) => group.images.length));
  const sections = SECTIONS.map((section) => {
    const own = groups.filter((group) => group.section === section);
    return {
      section,
      groups: own,
      images: sum(own.map((group) => group.images.length)),
      total: sum(all.filter((group) => group.section === section).map((group) => group.images.length)),
    };
  });
  const count = (part: number, total: number) => (isFiltered ? page.partOf(number(part), number(total)) : number(total));

  // The first one is of what is to be looked at, when there is any.
  const isOpen = (key: string) => view.toggled[key] ?? (shown <= FEW || key === groups[0]?.key);
  const toggle = (keys: readonly string[], isNowOpen: boolean) =>
    setView((old) => ({ ...old, toggled: { ...old.toggled, ...Object.fromEntries(keys.map((key) => [key, isNowOpen])) } }));
  const toggleAll = (isNowOpen: boolean) => toggle(groups.map(({ key }) => key), isNowOpen);
  /** Other images start again from the groups that are open by themselves. */
  const filter = (next: Partial<Pick<View, 'filters' | 'search'>>) => setView({ ...FIRST_VIEW, filters, search, ...next });
  /** The same, by a button that goes away with the filter. */
  const unfilter = (next: Parameters<typeof filter>[0]) => {
    filter(next);
    searchBox.current?.focus({ preventScroll: true });
  };

  const showRows = useCallback((group: string, rows: number) => setView((old) => ({ ...old, rows: { ...old.rows, [group]: rows } })), []);
  const open = useCallback((group: string, index: number) => openDetails({ group, index }), []);
  // Those seen last too, as the details close: also by Back, which does not ask this component.
  const details = opened ?? lastOpened;
  const openedGroup = groups.find(({ key }) => key === details?.group);
  const position = openedGroup?.images.findIndex(({ index }) => index === details?.index) ?? -1;
  if (opened !== lastOpened) {
    setLastOpened(opened);
    // The row of the image seen last has to be there, to take the focus.
    if (!opened && openedGroup && position >= (view.rows[openedGroup.key] ?? FIRST_ROWS)) showRows(openedGroup.key, position + 1);
  }

  // Images that a figure of the page counts under the name of a group, and that are in another one: of those shown, as all the numbers of the groups.
  const elsewhere = (id: GroupId, isCounted: (result: DetectionResult) => boolean) =>
    sum(groups.filter((group) => group.id !== id).map((group) => group.images.filter(({ result }) => isCounted(result)).length));
  const noMarkerElsewhere = elsewhere('no_marker', ({ status }) => status === 'no_marker');
  const onlineElsewhere = elsewhere('online', isC2paOnline);
  const adviceOf = ({ id }: ShownGroup): readonly string[] => {
    // Said once, under the title of the section.
    if (id === 'tools') return [];
    const advice = [page.groupAdvice[id]];
    if (id === 'no_marker' && noMarkerElsewhere > 0) advice.push(page.noMarkerElsewhere(number(noMarkerElsewhere)));
    if (id === 'online' && onlineElsewhere > 0) advice.push(page.onlineElsewhere(number(onlineElsewhere)));
    return advice;
  };
  const leadOf = (section: SectionId, own: readonly ShownGroup[]): string => {
    const { lead, none } = page.sections[section];
    if (own.length === 0) return none;
    if (section === 'rest') return `${lead} ${texts.noMarkerWarning}`;
    return own.some(({ id }) => id === 'tools') ? `${lead} ${page.toolGroups}` : lead;
  };
  // With filters on, a section they leave empty goes away.
  const visible = sections.filter((section) => section.images > 0 || !isFiltered);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <nav aria-label={page.goTo} className="grid grid-cols-3 gap-2 sm:gap-3">
        {sections.map(({ section, images, total }) => {
          const isThere = visible.some((other) => other.section === section);
          return (
            <button
              key={section}
              type="button"
              aria-disabled={!isThere}
              onClick={() => {
                const title = document.getElementById(sectionId(section));
                title?.focus({ preventScroll: true });
                title?.scrollIntoView({ block: 'start' });
              }}
              className="grid cursor-pointer content-start rounded-xl border bg-card p-2 text-left hover:border-input aria-disabled:cursor-default aria-disabled:border-dashed aria-disabled:text-muted-foreground sm:px-4 sm:py-3"
            >
              <span className="tabular-nums">
                <span className="text-2xl font-semibold sm:text-3xl">{number(images)}</span>
                {isFiltered && <span className="text-sm text-muted-foreground"> {page.ofTotal(number(total))}</span>}
              </span>{' '}
              <span className={classNames('text-xs sm:text-sm', isThere && 'underline decoration-input underline-offset-3')}>
                {page.sections[section].title}
              </span>
            </button>
          );
        })}
      </nav>

      <Overview counts={counts} total={images.length} filters={filters} onChange={(filters) => filter({ filters })} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={searchBox}
            type="search"
            aria-label={page.search}
            placeholder={page.search}
            value={search}
            onChange={({ target }) => filter({ search: target.value })}
            // WebKit leaves a text field that takes the focus under the header.
            onFocus={({ currentTarget }) => currentTarget.scrollIntoView({ block: 'nearest' })}
            className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground max-sm:basis-full sm:max-w-sm"
          />
          <span className="flex flex-wrap gap-2 sm:ml-auto">
            <Button size="sm" variant="outline" onClick={() => toggleAll(true)}>
              {page.openAll}
            </Button>
            <Button size="sm" variant="outline" onClick={() => toggleAll(false)}>
              {page.closeAll}
            </Button>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {/* Always there, so that what filters leave is announced. */}
          <p role="status" className="font-semibold tabular-nums">
            {isFiltered && (shown === 0 ? page.noneWithFilters : page.shownImages(number(shown), number(images.length)))}
          </p>
          {active.map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-label={page.removeFilter(name)}
              onClick={() => unfilter({ filters: { ...filters, [key]: null } })}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-muted px-2 text-left font-medium hover:outline"
            >
              {name}
              <CloseIcon className="size-3" />
            </button>
          ))}
          {isFiltered && (
            <Button size="sm" variant="outline" onClick={() => unfilter({ filters: NO_FILTERS, search: '' })}>
              {page.clearFilters}
            </Button>
          )}
        </div>
      </div>

      {shown > 0 && <p className="text-sm text-muted-foreground">{page.thumbnailsNote}</p>}

      {visible.map(({ section, groups, images, total }) => (
        <Section key={section} section={section} count={count(images, total)} lead={leadOf(section, groups)}>
          {groups.length > 0 && (
            <div className="divide-y overflow-hidden rounded-xl border">
              {groups.map((group) => (
                <Group
                  key={group.key}
                  group={group}
                  count={count(group.images.length, group.total)}
                  advice={adviceOf(group)}
                  isOpen={isOpen(group.key)}
                  onToggle={(isNowOpen) => toggle([group.key], isNowOpen)}
                >
                  <Rows group={group} rows={view.rows[group.key] ?? FIRST_ROWS} onMore={showRows} onOpen={open} />
                </Group>
              ))}
            </div>
          )}
        </Section>
      ))}

      <p className="text-sm text-muted-foreground">
        {/* The rest says it itself, when it is there. */}
        {sections.some(({ section, images }) => section === 'rest' && images === 0) && `${texts.noMarkerWarning} `}
        {texts.details.explanations.notVerified}
      </p>

      <ImageDialog
        opened={opened && openedGroup && position !== -1 ? { group: openedGroup, position } : null}
        onGoTo={(next) => {
          const image = openedGroup?.images[next];
          if (openedGroup && image) changeDetails({ group: openedGroup.key, index: image.index });
        }}
        onClose={closeDetails}
      />
    </div>
  );
}

function sum(numbers: readonly number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}
