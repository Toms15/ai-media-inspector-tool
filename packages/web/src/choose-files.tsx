import { useRef, type ChangeEvent } from 'react';
import { cn } from 'cn';
import { FileIcon, FolderIcon } from 'lucide-react';
import { listPicked } from './files.ts';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import type { ListFiles } from './use-scan.ts';

/** What will take the files that are being dragged over the page. */
export const DROPPING = 'rounded-xl bg-muted/50 ring-3 ring-ring/50';

/** Some mobile browsers have no folder picker: public/start.js says so to the styles, so that the page is right from the HTML on. */
export const WITH_FOLDERS = 'in-data-no-folders:hidden';
export const WITHOUT_FOLDERS = 'not-in-data-no-folders:hidden';

interface ChooseButtonProps extends Pick<Parameters<typeof Button>[0], 'variant' | 'size' | 'className'> {
  readonly what: 'folder' | 'files';
  readonly start: (list: ListFiles) => Promise<void>;
}

/** Opens the browser's choice of a folder or of files, and scans what is chosen. */
export function ChooseButton({ what, start, ...props }: ChooseButtonProps) {
  const { page } = useTexts();
  const input = useRef<HTMLInputElement>(null);
  const isFolder = what === 'folder';
  const Icon = isFolder ? FolderIcon : FileIcon;

  const onChange = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const picked = currentTarget.files;
    // An empty folder is a change with no files, and is scanned as such. Not in
    // WebKit: it sends `cancel`, exactly as for the Cancel button, so nothing
    // can be done there and the previous Report stays.
    if (!picked || (picked.length === 0 && !isFolder)) return;
    const listing = listPicked(picked);
    // So that choosing the same files again is a change.
    currentTarget.value = '';
    void start(() => listing);
  };

  return (
    <>
      <Button {...props} onClick={() => input.current?.click()}>
        <Icon data-icon="inline-start" />
        {isFolder ? page.chooseFolder : page.chooseFiles}
      </Button>
      <input ref={input} type="file" webkitdirectory={isFolder ? '' : undefined} multiple={!isFolder} hidden onChange={onChange} />
    </>
  );
}

interface ChooseFilesProps {
  readonly start: (list: ListFiles) => Promise<void>;
  /** Whether files are being dragged over the page. */
  readonly isDropping: boolean;
}

/** Another Scan, in one row that leaves the room to the Report. */
export function ChooseFiles({ start, isDropping }: ChooseFilesProps) {
  const { page } = useTexts();
  return (
    <div className={cn('flex flex-wrap items-center gap-2', isDropping && DROPPING)}>
      <ChooseButton what="folder" start={start} variant="outline" className={WITH_FOLDERS} />
      <ChooseButton what="files" start={start} variant="outline" />
      <p className="text-sm text-muted-foreground max-md:hidden">{page.dropHint}</p>
    </div>
  );
}
