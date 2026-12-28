import { memo, useId, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChevronRightIcon } from 'lucide-react';
import { imageReasons, type SectionId, type Texts } from '@imprinta/report';
import { useTexts } from './language.ts';
import type { ListedImage, ShownGroup } from './report-images.ts';
import { StatusBadge } from './status-label.tsx';
import { Thumbnail } from './thumbnail.tsx';
import { AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion.tsx';
import { Button } from './ui/button.tsx';
import { Item, ItemContent, ItemDescription, ItemTitle } from './ui/item.tsx';

/** The rows a group shows at first, and those that each request adds: a Scan of any size leaves the page short and light. */
export const FIRST_ROWS = 5;
const MORE_ROWS = 50;

/** The id of the title of a section, which takes the focus of who goes to it. */
export function sectionId(section: SectionId): string {
  return `section-${section}`;
}

/** The id of the row of an image, which takes the focus back from its details. */
export function rowId(index: number): string {
  return `image-${index}`;
}

/** The title of a group. The names of AI tools stay as they are in every language. */
export function groupTitle(texts: Texts, group: ShownGroup): ReactNode {
  switch (group.id) {
    case 'tools':
      return <span translate="no">{group.tools.join(' + ')}</span>;
    case 'review':
    case 'error':
    case 'no_marker':
    case 'unsupported':
      return texts.statuses[group.id];
    default:
      return texts.page.groupTitles[group.id];
  }
}

interface SectionProps {
  readonly section: SectionId;
  /** How many images it shows, in words. */
  readonly count: string;
  readonly lead: string;
  /** Its groups. */
  readonly children: ReactNode;
}

export function Section({ section, count, lead, children }: SectionProps) {
  const { page } = useTexts();
  const id = sectionId(section);
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <div>
        <h3 id={id} tabIndex={-1} className="w-fit text-lg font-semibold tracking-tight">
          {page.sections[section].title} <span className="font-normal whitespace-nowrap max-[20rem]:whitespace-normal text-muted-foreground tabular-nums">({count})</span>
        </h3>
        <p className="text-sm text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}

interface GroupProps {
  readonly group: ShownGroup;
  readonly count: string;
  /** What it means and what to do, each a paragraph: there also when it is closed. */
  readonly advice: readonly string[];
  /** Whether it opens and closes at once: many rows are not to be moved. */
  readonly isStill: boolean;
  readonly onToggle: (isOpen: boolean) => void;
  readonly children: ReactNode;
}

/** One of an Accordion, whose values are the keys of the groups. */
export function Group({ group, count, advice, isStill, onToggle, children }: GroupProps) {
  const texts = useTexts();
  const adviceId = useId();
  return (
    <AccordionItem value={group.key} onOpenChange={onToggle}>
      {/* The whole head can be clicked, but only the title names the button. */}
      <div className="relative">
        <AccordionTrigger aria-describedby={advice.length > 0 ? adviceId : undefined} className="px-4 after:absolute after:inset-0">
          <span className="min-w-0 wrap-anywhere">
            {groupTitle(texts, group)} <span className="font-normal whitespace-nowrap max-[20rem]:whitespace-normal text-muted-foreground tabular-nums">({count})</span>
          </span>
        </AccordionTrigger>
        {advice.length > 0 && (
          <div id={adviceId} className="-mt-1.5 pr-10 pb-2.5 pl-4.25 text-sm text-muted-foreground">
            {advice.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}
      </div>
      <AccordionContent isStill={isStill}>{children}</AccordionContent>
    </AccordionItem>
  );
}

/** How many rows a group shows when `asked` were asked for. One left over is not worth a button. */
function rowsShown(images: number, asked: number): number {
  return images <= asked + 1 ? images : asked;
}

interface RowsProps {
  readonly group: ShownGroup;
  /** How many were asked for. */
  readonly rows: number;
  readonly onMore: (group: string, rows: number) => void;
  readonly onOpen: (group: string, index: number) => void;
}

/** Drawn again only for other images or another language, and not as the details go from one image to the next. */
export const Rows = memo(function Rows({ group, rows, onMore, onOpen }: RowsProps) {
  const { number, page } = useTexts();
  const { key, images } = group;
  const shown = rowsShown(images.length, rows);
  const next = images[shown];
  return (
    <>
      {/* Without a marker, WebKit calls it a list only if told so. */}
      <ul role="list" className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-1 pt-0.75">
        {images.slice(0, shown).map((image) => (
          <Row
            key={image.index}
            image={image}
            hasStatus={group.section === 'declared' || group.id === 'online' || group.id === 'partly_read'}
            onOpen={() => onOpen(key, image.index)}
          />
        ))}
      </ul>
      {next && (
        <div className="px-4 pt-1 pb-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              flushSync(() => onMore(key, shown + MORE_ROWS));
              // The button moves far down, or goes away.
              document.getElementById(rowId(next.index))?.focus({ preventScroll: true });
            }}
          >
            {page.showMore(number(rowsShown(images.length, shown + MORE_ROWS) - shown))}
          </Button>
        </div>
      )}
    </>
  );
});

interface RowProps {
  readonly image: ListedImage;
  /** Whether it says its status, which the title of its group does not. */
  readonly hasStatus: boolean;
  readonly onOpen: () => void;
}

function Row({ image, hasStatus, onOpen }: RowProps) {
  const { index, name, folder, result } = image;
  const texts = useTexts();
  return (
    <li>
      <Item
        render={<button type="button" />}
        id={rowId(index)}
        aria-haspopup="dialog"
        onClick={onOpen}
        // The ring also when a mouse closed the details, to find the row again.
        className="items-start py-2 focus:border-ring focus:ring-3 focus:ring-ring/50 max-[16rem]:px-1 sm:items-center sm:gap-3"
      >
        {/* Not in an ItemMedia, and few elements in all: a group can have thousands of rows. */}
        <Thumbnail image={image} />
        <ItemContent className="min-w-0 gap-x-4 max-[16rem]:basis-full sm:grid sm:grid-cols-2 sm:items-center">
          {/* A file name is hostile input: isolated, and shown with the spaces it has. */}
          <span translate="no" className="min-w-0">
            <ItemTitle className="wrap-anywhere whitespace-pre-wrap">
              <bdi>{name}</bdi>
            </ItemTitle>
            {folder !== '' && (
              <ItemDescription className="text-xs wrap-anywhere whitespace-pre-wrap">
                <bdi>{folder}</bdi>
              </ItemDescription>
            )}
          </span>
          <span className="min-w-0">
            {hasStatus && <StatusBadge status={result.status} />}
            {imageReasons(texts, result).map((reason) => (
              <ItemDescription key={reason} className="text-xs">
                {reason}
              </ItemDescription>
            ))}
          </span>
        </ItemContent>
        <ChevronRightIcon className="size-4 self-center text-muted-foreground max-[16rem]:hidden" />
      </Item>
    </li>
  );
}
