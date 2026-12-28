/** A file to read. It is opened only when its turn comes. */
export interface FoundFile {
  /** Its path from the folder a person chose or dropped, that folder included, or just its name. */
  readonly path: string;
  readonly open: () => File | Promise<File>;
}

export interface Listing {
  readonly files: readonly FoundFile[];
  /** Dropped folders whose content cannot be listed. A folder picker leaves such folders out without a word. */
  readonly unreadableFolders: number;
  /** Whether it was cancelled before the end. */
  readonly isPartial: boolean;
}

/** The files of a file or folder picker. */
export function listPicked(picked: FileList): Listing {
  const files = Array.from(picked, (file) => {
    // Empty for a file picker. Chromium turns a backslash of a name into a slash there, and keeps it in `name`.
    const folder = file.webkitRelativePath.slice(0, -file.name.length);
    return { path: folder + file.name, open: () => file };
  });
  return { files: inOrder(files.filter(({ path }) => !isHidden(path))), unreadableFolders: 0, isPartial: false };
}

/** A file chosen or dropped by itself. */
export function chosenFile(file: File): FoundFile {
  return { path: file.name, open: () => file };
}

/** What was dropped. The browser gives access only during the event, so call it before any `await`. */
export function droppedItems(transfer: DataTransfer): (FileSystemEntry | File)[] {
  return Array.from(transfer.items, (item) => item.webkitGetAsEntry() ?? item.getAsFile()).filter(
    (item) => item !== null,
  );
}

/** The one file that was dropped, or null when it was more than one, or a folder. */
export function onlyFile([item, ...others]: readonly (FileSystemEntry | File)[]): FoundFile | null {
  if (!item || others.length > 0) return null;
  if (item instanceof File) return chosenFile(item);
  // isFile says which of the two kinds of entry it is; the DOM types do not.
  return item.isFile ? enteredFile(item as FileSystemFileEntry) : null;
}

/** The files among the dropped items, and in the dropped folders and their subfolders. */
export async function listDropped(items: readonly (FileSystemEntry | File)[], signal: AbortSignal): Promise<Listing> {
  const files: FoundFile[] = [];
  let unreadableFolders = 0;

  // A list and not recursion: a tree can be deeper than the stack.
  const pending = [...items];
  for (let item = pending.pop(); item && !signal.aborted; item = pending.pop()) {
    if (item instanceof File) {
      files.push(chosenFile(item));
      continue;
    }
    if (isHidden(pathOf(item))) continue;
    if (item.isDirectory) {
      try {
        // isDirectory says which of the two kinds of entry it is; the DOM types do not.
        for (const entry of await entriesOf(item as FileSystemDirectoryEntry)) pending.push(entry);
      } catch {
        unreadableFolders++;
      }
    } else {
      files.push(enteredFile(item as FileSystemFileEntry)); // As above.
    }
  }
  return { files: inOrder(files), unreadableFolders, isPartial: signal.aborted };
}

function enteredFile(entry: FileSystemFileEntry): FoundFile {
  return { path: pathOf(entry), open: () => new Promise((resolve, reject) => entry.file(resolve, reject)) };
}

function pathOf(entry: FileSystemEntry): string {
  return entry.fullPath.replace(/^\//, '');
}

/** Everything in a dropped folder. The browser hands it over in batches, and an empty one is the end. */
async function entriesOf(folder: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = folder.createReader();
  const entries: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return entries;
    for (const entry of batch) entries.push(entry);
  }
}

/** Whether something below the chosen folder is hidden. What a person named directly never is, as for the command. */
function isHidden(path: string): boolean {
  return path.includes('/.');
}

/** Sorted as the command lists them: by name, folder by folder. */
function inOrder(files: readonly FoundFile[]): FoundFile[] {
  // No name contains a NUL, and it comes before every other character.
  return files
    .map((file) => ({ file, key: file.path.replaceAll('/', '\0') }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ file }) => file);
}
