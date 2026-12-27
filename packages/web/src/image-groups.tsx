import { memo, useId, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { imageReasons, type SectionId, type Texts } from '@imprinta/report';
import { useTexts } from './language.ts';
import type { ListedImage, ShownGroup } from './report-images.ts';
import { StatusLabel } from './status-label.tsx';
import { Thumbnail, type PageThumbnails } from './thumbnail.tsx';
import { Button } from './ui/button.tsx';
import { classNames } from './ui/class-names.ts';
import { ChevronIcon } from './ui/icons.tsx';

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
        <h3 id={id} tabIndex={-1} className="w-fit scroll-mt-4 text-lg font-semibold tracking-tight">
          {page.sections[section].title} <span className="font-normal whitespace-nowrap tabular-nums">({count})</span>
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
  readonly isOpen: boolean;
  readonly onToggle: (isOpen: boolean) => void;
  readonly children: ReactNode;
}

export function Group({ group, count, advice, isOpen, onToggle, children }: GroupProps) {
  const texts = useTexts();
  const adviceId = useId();
  return (
    <section>
      <div className={classNames('relative py-2.5 pr-12 pl-4 text-sm hover:bg-muted/60', isOpen && 'border-b bg-card')}>
        <h4 className="font-semibold">
          {/* The whole head can be clicked, but only the title names the button. */}
          <button
            type="button"
            aria-expanded={isOpen}
            aria-describedby={advice.length > 0 ? adviceId : undefined}
            onClick={() => onToggle(!isOpen)}
            className="cursor-pointer rounded-sm text-left wrap-anywhere after:absolute after:inset-0"
          >
            {groupTitle(texts, group)} <span className="font-normal whitespace-nowrap tabular-nums">({count})</span>
          </button>
        </h4>
        {advice.length > 0 && (
          <div id={adviceId} className="text-muted-foreground">
            {advice.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
        )}
        <ChevronIcon className={classNames('absolute top-3 right-4', isOpen && 'rotate-180')} />
      </div>
      {isOpen && children}
    </section>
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
  readonly thumbnails: PageThumbnails;
  readonly onMore: (group: string, rows: number) => void;
  readonly onOpen: (group: string, index: number) => void;
}

/** Drawn again only for other images or another language, and not as the details go from one image to the next. */
export const Rows = memo(function Rows({ group, rows, thumbnails, onMore, onOpen }: RowsProps) {
  const { number, page } = useTexts();
  const { key, images } = group;
  const shown = rowsShown(images.length, rows);
  const next = images[shown];
  return (
    <>
      {/* Without a marker, WebKit calls it a list only if told so. */}
      <ul role="list" className="divide-y">
        {images.slice(0, shown).map((image) => (
          <Row
            key={image.index}
            image={image}
            thumbnails={thumbnails}
            hasStatus={group.section === 'declared' || group.id === 'online' || group.id === 'partly_read'}
            onOpen={() => onOpen(key, image.index)}
          />
        ))}
      </ul>
      {next && (
        <div className="border-t px-4 py-2">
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
  readonly thumbnails: PageThumbnails;
  /** Whether it says its status, which the title of its group does not. */
  readonly hasStatus: boolean;
  readonly onOpen: () => void;
}

function Row({ image, thumbnails, hasStatus, onOpen }: RowProps) {
  const { index, name, folder, result } = image;
  const texts = useTexts();
  return (
    <li>
      <button
        type="button"
        id={rowId(index)}
        aria-haspopup="dialog"
        onClick={onOpen}
        // Outlined also when a mouse closed the details, to find the row again.
        className="group/row flex w-full scroll-my-16 cursor-pointer items-start gap-3 px-4 py-2 text-left text-sm hover:bg-muted/60 focus:outline-2 focus:-outline-offset-2 focus:outline-ring sm:items-center"
      >
        <Thumbnail image={image} thumbnails={thumbnails} />
        <span className="grid min-w-0 flex-1 gap-x-4 gap-y-1 sm:grid-cols-2 sm:items-center">
          {/* A file name is hostile input: isolated, and shown with the spaces it has. */}
          <span translate="no" className="min-w-0">
            <span className="block font-medium wrap-anywhere whitespace-pre-wrap underline decoration-input underline-offset-3 group-hover/row:decoration-foreground">
              <bdi>{name}</bdi>
            </span>
            {folder !== '' && (
              <span className="block text-xs wrap-anywhere whitespace-pre-wrap text-muted-foreground">
                <bdi>{folder}</bdi>
              </span>
            )}
          </span>
          <span className="min-w-0">
            {hasStatus && <StatusLabel status={result.status} />}
            {imageReasons(texts, result).map((reason) => (
              <span key={reason} className="block text-xs text-muted-foreground">
                {reason}
              </span>
            ))}
          </span>
        </span>
      </button>
    </li>
  );
}
