import { memo, useMemo, useRef, useState } from 'react';
import { errorText, isC2paOnline, printable } from '@ai-media-inspector/report';
import { isChosen, provenanceName, type Filters } from './filters.tsx';
import { ImageDetails } from './image-details.tsx';
import { useTexts } from './language.ts';
import type { ScannedImage } from './scan.ts';
import { StatusLabel } from './status-label.tsx';
import { Button } from './ui/button.tsx';
import { Dialog, DialogContent } from './ui/dialog.tsx';
import { CloseIcon } from './ui/icons.tsx';

/** Most rows in the page at once, so that a Scan of any size leaves it light. */
const PAGE_SIZE = 100;

interface ImageListProps {
  readonly images: readonly ScannedImage[];
  readonly filters: Filters;
  readonly onClear: () => void;
  /** From 0. */
  readonly page: number;
  readonly onPage: (page: number) => void;
}

/** One page of the images that both filters let through. */
export function ImageList({ images, filters, onClear, page, onPage }: ImageListProps) {
  const texts = useTexts();
  const { number, page: words } = texts;
  const { status, provenance } = filters;
  const start = useRef<HTMLParagraphElement>(null);

  const chosen = useMemo(() => images.filter((image) => isChosen(filters, image)), [images, filters]);
  const first = page * PAGE_SIZE;
  const shown = useMemo(() => chosen.slice(first, first + PAGE_SIZE), [chosen, first]);

  const pager = {
    isFirst: page === 0,
    isLast: first + PAGE_SIZE >= chosen.length,
    onStep: (step: number) => onPage(page + step),
  };
  return (
    <div className="grid min-w-0 gap-2 border-t pt-3 lg:border-0 lg:pt-0">
      <h3 id="images" className="sr-only">
        {words.images}
      </h3>
      {(status !== null || provenance !== null) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {status !== null && <ActiveFilter name={texts.statuses[status]} />}
          {provenance !== null && <ActiveFilter name={provenanceName(texts, provenance)} />}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClear();
              // It goes away with the filters.
              start.current?.focus();
            }}
          >
            <CloseIcon />
            {words.clearFilters}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p ref={start} role="status" tabIndex={-1} className="scroll-mt-4 text-sm font-semibold tabular-nums">
          {shown.length === 0
            ? words.noneWithFilters
            : words.range(number(first + 1), number(first + shown.length), number(chosen.length))}
        </p>
        {chosen.length > PAGE_SIZE && <Pager {...pager} />}
      </div>
      {shown.length > 0 && <ImageTable images={shown} />}
      {chosen.length > PAGE_SIZE && (
        <div className="flex justify-end">
          <Pager
            {...pager}
            onStep={(step) => {
              pager.onStep(step);
              // The new page is read from its start, far above. Focus alone does not scroll to what already has it.
              start.current?.focus();
              start.current?.scrollIntoView({ block: 'nearest' });
            }}
          />
        </div>
      )}
    </div>
  );
}

function ActiveFilter({ name }: { readonly name: string }) {
  return <span className="rounded-md bg-muted px-2 py-1 font-medium">{name}</span>;
}

interface PagerProps {
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly onStep: (step: number) => void;
}

function Pager({ isFirst, isLast, onStep }: PagerProps) {
  const { page } = useTexts();
  // Not `disabled`, which would drop the focus of whoever reaches the first or last page.
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" aria-disabled={isFirst} onClick={() => !isFirst && onStep(-1)}>
        {page.previous}
      </Button>
      <Button variant="outline" size="sm" aria-disabled={isLast} onClick={() => !isLast && onStep(1)}>
        {page.next}
      </Button>
    </div>
  );
}

/** The image whose details are open, and the button they were opened from. */
interface Opened {
  readonly image: ScannedImage;
  readonly opener: HTMLButtonElement;
}

function ImageTable({ images }: { readonly images: readonly ScannedImage[] }) {
  const { page } = useTexts();
  const [opened, setOpened] = useState<Opened | null>(null);
  return (
    <>
      <p className="text-sm text-muted-foreground">{page.openDetails}</p>
      <table aria-labelledby="images" className="w-full table-fixed text-sm">
        <thead className="border-b text-left">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium text-muted-foreground">
              {page.file}
            </th>
            <th scope="col" className="w-[44%] py-2 font-medium text-muted-foreground sm:w-64">
              {page.status}
            </th>
          </tr>
        </thead>
        <Rows images={images} onOpen={setOpened} />
      </table>
      <Dialog open={opened !== null} onOpenChange={(isOpen) => !isOpen && setOpened(null)}>
        {opened && (
          // Not left to the browser: a click gives a button no focus in WebKit, so there it would have none to go back to.
          <DialogContent title={page.imageDetails} finalFocus={() => opened.opener.isConnected && opened.opener}>
            <ImageDetails path={opened.image.path} result={opened.image.result} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

interface RowsProps {
  readonly images: readonly ScannedImage[];
  readonly onOpen: (opened: Opened) => void;
}

/** Drawn again only for other images or another language, and not when details open or close. */
const Rows = memo(function Rows({ images, onOpen }: RowsProps) {
  const texts = useTexts();
  return (
    <tbody>
      {images.map((image, index) => {
        const { path, result } = image;
        const notes = [errorText(texts, result), isC2paOnline(result) ? texts.provenanceCounts.onlineFile : null];
        return (
          // The same path can come twice. The outline is where the details were opened from, also when a mouse closed them.
          <tr key={index} className="border-b align-top hover:bg-muted/50 has-[button:focus]:outline-2 has-[button:focus]:-outline-offset-2 has-[button:focus]:outline-ring">
            <th scope="row" translate="no" className="py-2 pr-3 text-left font-normal">
              <button
                type="button"
                aria-haspopup="dialog"
                className="cursor-pointer rounded-xs text-left wrap-anywhere whitespace-pre-wrap underline decoration-input underline-offset-3 hover:decoration-foreground"
                onClick={({ currentTarget }) => onOpen({ image, opener: currentTarget })}
              >
                {/* A file name is hostile input: isolated, and shown with the spaces it has. */}
                <bdi>{printable(path)}</bdi>
              </button>
            </th>
            <td className="py-2">
              <StatusLabel status={result.status} />
              {notes.map((note) => note !== null && <p key={note} className="mt-0.5 text-xs text-muted-foreground">{note}</p>)}
            </td>
          </tr>
        );
      })}
    </tbody>
  );
});
