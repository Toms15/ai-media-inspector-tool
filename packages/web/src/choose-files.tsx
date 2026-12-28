import { useRef, type ChangeEvent } from 'react';
import { cn } from 'cn';
import { FileIcon, FolderIcon, ScanSearchIcon } from 'lucide-react';
import { listPicked } from './files.ts';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty.tsx';
import type { ListFiles } from './use-scan.ts';

/** What will take the files that are being dragged over the page. */
export const DROPPING = 'rounded-xl bg-muted/50 ring-3 ring-ring/50';

interface ChooseFilesProps {
  readonly start: (list: ListFiles) => Promise<void>;
  /** Whether it leaves the room to a Report. */
  readonly isCompact: boolean;
  /** Whether files are being dragged over the page. */
  readonly isDropping: boolean;
}

/** Some mobile browsers have no folder picker. */
const HAS_FOLDER_PICKER = 'webkitdirectory' in HTMLInputElement.prototype;

export function ChooseFiles({ start, isCompact, isDropping }: ChooseFilesProps) {
  const { page } = useTexts();
  const folder = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);

  const onChange = ({ currentTarget: input }: ChangeEvent<HTMLInputElement>) => {
    const picked = input.files;
    // An empty folder is a change with no files, and is scanned as such. Not in
    // WebKit: it sends `cancel`, exactly as for the Cancel button, so nothing
    // can be done there and the previous Report stays.
    if (!picked || (picked.length === 0 && input !== folder.current)) return;
    const listing = listPicked(picked);
    // So that choosing the same files again is a change.
    input.value = '';
    void start(() => listing);
  };

  const buttons = (
    <>
      {HAS_FOLDER_PICKER && (
        <Button variant={isCompact ? 'outline' : 'default'} onClick={() => folder.current?.click()}>
          <FolderIcon data-icon="inline-start" />
          {page.chooseFolder}
        </Button>
      )}
      <Button variant="outline" onClick={() => files.current?.click()}>
        <FileIcon data-icon="inline-start" />
        {page.chooseFiles}
      </Button>
      <input ref={folder} type="file" webkitdirectory="" hidden onChange={onChange} />
      <input ref={files} type="file" multiple hidden onChange={onChange} />
    </>
  );
  if (isCompact) {
    return (
      <div className={cn('flex flex-wrap items-center gap-2', isDropping && DROPPING)}>
        {buttons}
        <p className="text-sm text-muted-foreground max-md:hidden">{page.dropHint}</p>
      </div>
    );
  }
  return (
    <Empty className={cn('border sm:py-12', isDropping && DROPPING)}>
      {/* Before the buttons, so that it is read before any file is chosen. */}
      <EmptyHeader>
        <EmptyMedia>
          <ScanSearchIcon />
        </EmptyMedia>
        <EmptyTitle>{page.intro}</EmptyTitle>
        <EmptyDescription>{page.privacy}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">{buttons}</EmptyContent>
      <EmptyDescription className="grid max-w-md gap-2">
        <p>{page.dropHint}</p>
        <p>{page.uploadPrompt}</p>
      </EmptyDescription>
    </Empty>
  );
}
