import { RULES_VERSION, type DetectedStatus } from '@ai-media-inspector/core';
import {
  DETECTED_STATUSES,
  errorText,
  languageOf,
  NO_IMAGES,
  printable,
  TEXTS,
  type StatusCounts,
  type Texts,
} from '@ai-media-inspector/report';
import { droppedItems, listDropped, listPicked, type Listing } from './files.ts';
import { scan, type ScannedImage } from './scan.ts';

/** Most rows in the page at once, so that a Scan of any size leaves it light. */
const PAGE_SIZE = 100;

/** The running Scan. */
interface Running {
  readonly controller: AbortController;
  readonly filesRead: number;
  /** Null while the files are being listed. */
  readonly totalFiles: number | null;
}

/** What the page shows of a Scan, running or ended. */
interface Report {
  readonly counts: StatusCounts;
  /** Empty until the Scan ends. */
  readonly images: readonly ScannedImage[];
  readonly unreadableFolders: number;
  readonly isPartial: boolean;
}

const el = {
  language: element('language', HTMLSelectElement),
  choose: element('choose', HTMLElement),
  chooseFolder: element('choose-folder', HTMLButtonElement),
  chooseFiles: element('choose-files', HTMLButtonElement),
  folder: element('folder', HTMLInputElement),
  files: element('files', HTMLInputElement),
  scanning: element('scanning', HTMLElement),
  progress: element('progress', HTMLProgressElement),
  cancel: element('cancel', HTMLButtonElement),
  message: element('message', HTMLElement),
  report: element('report', HTMLElement),
  reportHeading: element('report-heading', HTMLElement),
  filter: element('filter', HTMLFieldSetElement),
  filterOptions: element('filter-options', HTMLElement),
  images: element('images', HTMLElement),
  range: element('range', HTMLElement),
  pageButtons: element('page-buttons', HTMLElement),
  previous: element('previous', HTMLButtonElement),
  next: element('next', HTMLButtonElement),
  table: element('table', HTMLTableElement),
  rows: element('rows', HTMLElement),
};

let texts = TEXTS[languageOf(navigator.language)];
let running: Running | null = null;
let report: Report | null = null;
/** The status whose images are listed; null for all of them. */
let filter: DetectedStatus | null = null;
/** The page of the table, from 0. */
let page = 0;
/** What the live region says, in any language. */
let message: (texts: Texts) => string = () => '';

const filterOptions = [null, ...DETECTED_STATUSES].map((status) => {
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'status';
  input.checked = status === filter;
  input.addEventListener('change', () => {
    filter = status;
    page = 0;
    renderImages();
  });
  const name = document.createElement('span');
  const count = document.createElement('strong');
  const label = document.createElement('label');
  label.dataset.status = status ?? 'all';
  label.append(input, name, count);
  el.filterOptions.append(label);
  return { status, input, name, count };
});

/** Runs a Scan of what `list` gives, and shows its Report. */
async function start(list: (signal: AbortSignal) => Listing | Promise<Listing>): Promise<void> {
  const controller = new AbortController();
  const { signal } = controller;
  running = { controller, filesRead: 0, totalFiles: null };
  report = { counts: NO_IMAGES, images: [], unreadableFolders: 0, isPartial: false };
  filter = null;
  page = 0;
  for (const { status, input } of filterOptions) input.checked = status === filter;
  message = (texts) => texts.page.listing;
  render();

  const { files, unreadableFolders, isPartial } = await list(signal);
  let tenths = 0;
  const outcome = await scan(files, signal, (filesRead, counts) => {
    running = { controller, filesRead, totalFiles: files.length };
    report = { counts, images: [], unreadableFolders, isPartial: false };
    const reached = Math.floor((filesRead / files.length) * 10);
    if (reached > tenths && !signal.aborted) {
      tenths = reached;
      message = (texts) => texts.page.percentRead(texts.number(reached * 10));
    }
    renderProgress();
    renderReport();
  });

  running = null;
  report = { ...outcome, unreadableFolders, isPartial: isPartial || outcome.isPartial };
  const { images } = outcome;
  const { isPartial: wasCancelled } = report;
  message = (texts) => texts.page[wasCancelled ? 'cancelled' : 'complete'](texts.number(images.length));
  render();
}

function render(): void {
  const focused = document.activeElement;
  el.choose.hidden = running !== null;
  el.scanning.hidden = running === null;
  el.report.hidden = report === null;
  renderTexts();
  renderProgress();
  renderReport();
  renderImages();
  // Whoever used the control that has just been hidden goes on from the next one.
  if (focused?.closest('[hidden]')) (running ? el.cancel : el.reportHeading).focus();
}

/** The texts that depend on the language alone. */
function renderTexts(): void {
  document.documentElement.lang = el.language.value;
  const { page } = texts;
  const byId: Readonly<Record<string, string>> = {
    'language-label': page.language,
    intro: page.intro,
    'choose-folder': page.chooseFolder,
    'choose-files': page.chooseFiles,
    'drop-hint': page.dropHint,
    'upload-prompt': page.uploadPrompt,
    privacy: page.privacy,
    'result-lost': page.resultLost,
    cancel: page.cancel,
    'report-heading': page.report,
    'filter-label': texts.imagesByStatus,
    'no-marker-warning': texts.noMarkerWarning,
    previous: page.previous,
    next: page.next,
    'table-caption': page.images,
    'file-column': page.file,
    'status-column': page.status,
    'rules-version': texts.rulesVersion(RULES_VERSION),
  };
  for (const [id, text] of Object.entries(byId)) say(element(id, HTMLElement), text);
  for (const { status, name } of filterOptions) say(name, status ? texts.statuses[status] : page.allImages);
}

function renderProgress(): void {
  say(el.message, message(texts));
  if (!running) return;
  const { filesRead, totalFiles, controller } = running;
  const { number, page } = texts;
  say(
    element('progress-label', HTMLElement),
    totalFiles === null ? page.listing : page.filesRead(number(filesRead), number(totalFiles)),
  );
  // Without a value, the bar says that how long it takes is not known.
  if (totalFiles === null) el.progress.removeAttribute('value');
  else {
    el.progress.max = totalFiles;
    el.progress.value = filesRead;
  }
  el.cancel.ariaDisabled = String(controller.signal.aborted);
}

function renderReport(): void {
  if (!report) return;
  const { counts, unreadableFolders, isPartial } = report;
  const total = DETECTED_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  for (const { status, count } of filterOptions) say(count, texts.number(status ? counts[status] : total));
  // There is nothing to filter until the Scan ends.
  el.filter.disabled = running !== null;
  sayIf(isPartial, 'partial', texts.partialReport);
  sayIf(!running && total === 0, 'no-images', texts.noImages);
  sayIf(unreadableFolders > 0, 'folders-not-read', `${texts.foldersNotRead}: ${texts.number(unreadableFolders)}`);
}

/** The table: one page of the images with the chosen status. */
function renderImages(): void {
  const all = report?.images ?? [];
  el.images.hidden = all.length === 0;
  const chosen = filter === null ? all : all.filter(({ reading }) => reading.status === filter);
  const first = page * PAGE_SIZE;
  const shown = chosen.slice(first, first + PAGE_SIZE);
  const isLastPage = first + PAGE_SIZE >= chosen.length;

  const { number, page: words } = texts;
  const range = words.range(number(first + 1), number(first + shown.length), number(chosen.length));
  say(el.range, all.length === 0 ? '' : shown.length === 0 ? words.noneWithStatus : range);
  el.pageButtons.hidden = chosen.length <= PAGE_SIZE;
  // Not `disabled`, which would drop the focus of whoever reaches the first or last page.
  el.previous.ariaDisabled = String(page === 0);
  el.next.ariaDisabled = String(isLastPage);
  el.table.hidden = shown.length === 0;
  el.rows.replaceChildren(...shown.map(rowFor));
}

function rowFor({ path, reading }: ScannedImage): HTMLTableRowElement {
  const row = document.createElement('tr');

  const file = document.createElement('th');
  file.scope = 'row';
  file.translate = false;
  // Isolated and only ever set as text: a file name is hostile input.
  const name = document.createElement('bdi');
  name.textContent = printable(path);
  file.append(name);

  const status = document.createElement('td');
  const label = document.createElement('span');
  label.className = 'status';
  label.dataset.status = reading.status;
  label.textContent = texts.statuses[reading.status];
  status.append(label);
  const problem = errorText(texts, reading);
  if (problem !== null) {
    const reason = document.createElement('p');
    reason.textContent = problem;
    status.append(reason);
  }

  row.append(file, status);
  return row;
}

/** Sets a text only when it changes, so that a live region does not repeat itself. */
function say(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}

function sayIf(condition: boolean, id: string, text: string): void {
  const target = element(id, HTMLElement);
  target.hidden = !condition;
  say(target, condition ? text : '');
}

/** The element of index.html with this id. */
function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`No ${type.name} #${id} in the page`);
  return found;
}

function isDisabled(button: HTMLButtonElement): boolean {
  return button.ariaDisabled === 'true';
}

el.language.addEventListener('change', () => {
  texts = TEXTS[el.language.value === 'it' ? 'it' : 'en'];
  render();
});

// Some mobile browsers have no folder picker.
el.chooseFolder.hidden = !('webkitdirectory' in el.folder);

for (const [button, input] of [
  [el.chooseFolder, el.folder],
  [el.chooseFiles, el.files],
] as const) {
  button.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const { files } = input;
    // An empty folder is a change with no files, and is scanned as such. Not in
    // WebKit: it sends `cancel`, exactly as for the Cancel button, so nothing
    // can be done there and the previous Report stays.
    if (!files || (files.length === 0 && input !== el.folder)) return;
    const listing = listPicked(files);
    // So that choosing the same files again is a change.
    input.value = '';
    void start(() => listing);
  });
}

el.cancel.addEventListener('click', () => {
  if (!running || isDisabled(el.cancel)) return;
  running.controller.abort();
  message = (texts) => texts.page.cancelling;
  renderProgress();
});

for (const [button, step] of [
  [el.previous, -1],
  [el.next, 1],
] as const) {
  button.addEventListener('click', () => {
    if (isDisabled(button)) return;
    page += step;
    renderImages();
  });
}

// Anywhere on the page: a file dropped beside a smaller target would open in
// the tab, and the result would be lost.
function showDropTarget(isOver: boolean): void {
  document.body.classList.toggle('dropping', isOver);
}
window.addEventListener('dragover', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = running ? 'none' : 'copy';
  showDropTarget(!running);
});
window.addEventListener('dragleave', (event) => {
  if (event.relatedTarget === null) showDropTarget(false);
});
window.addEventListener('drop', (event) => {
  showDropTarget(false);
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  const items = droppedItems(event.dataTransfer);
  if (!running && items.length > 0) void start((signal) => listDropped(items, signal));
});

el.language.value = languageOf(navigator.language);
render();
