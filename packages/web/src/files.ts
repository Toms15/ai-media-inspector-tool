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

/** What was dropped. The browser gives access only during the event, so call it before any `await`. */
export function droppedItems(transfer: DataTransfer): (FileSystemEntry | File)[] {
  return Array.from(transfer.items, (item) => item.webkitGetAsEntry() ?? item.getAsFile()).filter(
    (item) => item !== null,
  );
}

/** The files among the dropped items, and in the dropped folders and their subfolders. */
export async function listDropped(items: readonly (FileSystemEntry | File)[], signal: AbortSignal): Promise<Listing> {
  const files: FoundFile[] = [];
  let unreadableFolders = 0;

  // A list and not recursion: a tree can be deeper than the stack.
  const pending = [...items];
  for (let item = pending.pop(); item && !signal.aborted; item = pending.pop()) {
    if (item instanceof File) {
      const file = item;
      files.push({ path: file.name, open: () => file });
      continue;
    }
    const path = item.fullPath.replace(/^\//, '');
    if (isHidden(path)) continue;
    if (item.isDirectory) {
      try {
        // isDirectory says which of the two kinds of entry it is; the DOM types do not.
        for (const entry of await entriesOf(item as FileSystemDirectoryEntry)) pending.push(entry);
      } catch {
        unreadableFolders++;
      }
    } else {
      const entry = item as FileSystemFileEntry; // As above.
      files.push({ path, open: () => new Promise((resolve, reject) => entry.file(resolve, reject)) });
    }
  }
  return { files: inOrder(files), unreadableFolders, isPartial: signal.aborted };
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
