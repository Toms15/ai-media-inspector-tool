import { useRef, type ChangeEvent } from 'react';
import { listPicked } from './files.ts';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { classNames } from './ui/class-names.ts';
import { FileIcon, FolderIcon } from './ui/icons.tsx';
import type { ListFiles } from './use-scan.ts';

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

  const iconClass = isCompact ? 'max-sm:hidden' : '';
  return (
    <div
      className={classNames(
        'grid gap-3',
        !isCompact && 'justify-items-center rounded-xl border border-dashed border-input bg-card px-4 py-8 text-center sm:py-12',
        isDropping && 'rounded-xl bg-muted outline-2 outline-offset-2 outline-primary',
      )}
    >
      <div className={classNames('flex flex-wrap items-center gap-2', !isCompact && 'justify-center')}>
        {HAS_FOLDER_PICKER && (
          <Button
            variant={isCompact ? 'outline' : 'default'}
            size={isCompact ? 'sm' : 'default'}
            onClick={() => folder.current?.click()}
          >
            <FolderIcon className={iconClass} />
            {page.chooseFolder}
          </Button>
        )}
        <Button variant="outline" size={isCompact ? 'sm' : 'default'} onClick={() => files.current?.click()}>
          <FileIcon className={iconClass} />
          {page.chooseFiles}
        </Button>
        <p className={classNames('text-sm text-muted-foreground', isCompact ? 'max-md:hidden' : 'basis-full')}>{page.dropHint}</p>
      </div>
      {!isCompact && <p className="max-w-prose text-sm text-muted-foreground">{page.uploadPrompt}</p>}
      <input ref={folder} type="file" webkitdirectory="" hidden onChange={onChange} />
      <input ref={files} type="file" multiple hidden onChange={onChange} />
    </div>
  );
}
