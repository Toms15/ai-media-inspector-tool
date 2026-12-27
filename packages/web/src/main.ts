import { RULES_VERSION, type DetectedStatus } from '@ai-media-inspector/core';
import {
  combinationOf,
  DETECTED_STATUSES,
  errorText,
  isC2paOnline,
  languageOf,
  NO_COUNTS,
  printable,
  PROVENANCE_COMBINATIONS,
  TEXTS,
  topTools,
  type Counts,
  type ProvenanceCombination,
  type Texts,
} from '@ai-media-inspector/report';
import { contentOf } from './details.ts';
import { downloadCsv } from './download.ts';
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
  readonly counts: Counts;
  /** Empty until the Scan ends. */
  readonly images: readonly ScannedImage[];
  readonly unreadableFolders: number;
  readonly isPartial: boolean;
}

/** What the images can be filtered by beside the status. Those with C2PA only online are a part of those with C2PA. */
type ProvenanceFilter = ProvenanceCombination | 'c2pa_online';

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
  download: element('download', HTMLElement),
  downloadCsv: element('download-csv', HTMLButtonElement),
  statusFilter: element('status-filter', HTMLFieldSetElement),
  provenanceAndTools: element('provenance-and-tools', HTMLElement),
  provenanceFilter: element('provenance-filter', HTMLFieldSetElement),
  tools: element('tools', HTMLElement),
  images: element('images', HTMLElement),
  range: element('range', HTMLElement),
  pageButtons: element('page-buttons', HTMLElement),
  previous: element('previous', HTMLButtonElement),
  next: element('next', HTMLButtonElement),
  table: element('table', HTMLTableElement),
  rows: element('rows', HTMLElement),
  details: element('details', HTMLDialogElement),
  detailsTitle: element('details-title', HTMLElement),
  closeDetails: element('close-details', HTMLButtonElement),
  detailsContent: element('details-content', HTMLElement),
};

let texts = TEXTS[languageOf(navigator.language)];
let running: Running | null = null;
let report: Report | null = null;
/** The status and the provenance whose images are listed; null for any. */
let status: DetectedStatus | null = null;
let provenance: ProvenanceFilter | null = null;
/** The page of the table, from 0. */
let page = 0;
/** What the live region says, in any language. */
let message: (texts: Texts) => string = () => '';

const statusOptions = filterOptions('status', DETECTED_STATUSES, (chosen) => (status = chosen));
for (const { value, label } of statusOptions) label.dataset.status = value ?? 'all';
const provenanceOptions = filterOptions(
  'provenance',
  [...PROVENANCE_COMBINATIONS, 'c2pa_online'] as const,
  (chosen) => (provenance = chosen),
);

/** Adds the radio buttons of a filter to the page: one for all the images, whose value is null, then one per value. */
function filterOptions<Value extends string>(filter: string, values: readonly Value[], choose: (value: Value | null) => void) {
  return [null, ...values].map((value) => {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = filter;
    input.addEventListener('change', () => {
      choose(value);
      page = 0;
      renderImages();
    });
    const name = document.createElement('span');
    const count = document.createElement('strong');
    const label = document.createElement('label');
    label.append(input, name, count);
    element(`${filter}-options`, HTMLElement).append(label);
    return { value, label, input, name, count };
  });
}

/** Runs a Scan of what `list` gives, and shows its Report. */
async function start(list: (signal: AbortSignal) => Listing | Promise<Listing>): Promise<void> {
  const controller = new AbortController();
  const { signal } = controller;
  // Files can be dropped while it is open.
  el.details.close();
  running = { controller, filesRead: 0, totalFiles: null };
  report = { counts: NO_COUNTS, images: [], unreadableFolders: 0, isPartial: false };
  status = null;
  provenance = null;
  page = 0;
  for (const { value, input } of [...statusOptions, ...provenanceOptions]) input.checked = value === null;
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
  // Whoever used the control that has just been hidden, or taken away with its row, goes on from the next one.
  if (focused?.isConnected === false || focused?.closest('[hidden]')) (running ? el.cancel : el.reportHeading).focus();
}

/** The texts that depend on the language alone. */
function renderTexts(): void {
  document.documentElement.lang = el.language.value;
  const { page, provenanceCounts } = texts;
  const { howItWorks } = page;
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
    'how-title': howItWorks.title,
    'how-read-title': howItWorks.readTitle,
    'how-limits-title': howItWorks.limitsTitle,
    'download-csv': page.downloadCsv,
    'csv-holds': page.csvHolds,
    'status-filter-label': texts.imagesByStatus,
    'no-marker-warning': texts.noMarkerWarning,
    'provenance-filter-label': provenanceCounts.title,
    'provenance-meaning': provenanceCounts.meaning,
    'tools-title': texts.toolCounts.title,
    'open-details': page.openDetails,
    previous: page.previous,
    next: page.next,
    'table-caption': page.images,
    'file-column': page.file,
    'status-column': page.status,
    'rules-version': texts.rulesVersion(RULES_VERSION),
    'details-title': page.imageDetails,
    'close-details': page.close,
  };
  for (const [id, text] of Object.entries(byId)) say(element(id, HTMLElement), text);
  for (const { value, name } of statusOptions) say(name, value ? texts.statuses[value] : page.allImages);
  for (const { value, name } of provenanceOptions) {
    if (value === null) say(name, page.allImages);
    else say(name, value === 'c2pa_online' ? page.onlineOnly : provenanceCounts.combinations[value]);
  }
  const [onMetadata, onPixels, onLoss, onOnline, onCompliance] = howItWorks.limits;
  const { notVerified } = texts.details.explanations;
  list('how-read', howItWorks.read);
  list('how-limits', [onMetadata, onPixels, onLoss, texts.noMarkerWarning, onOnline, notVerified, onCompliance]);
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
  const { statuses, c2paOnline } = counts;
  const total = DETECTED_STATUSES.reduce((sum, status) => sum + statuses[status], 0);
  for (const { value, count } of statusOptions) say(count, texts.number(value ? statuses[value] : total));
  for (const { value, label, count } of provenanceOptions) {
    const images = value === null ? total : value === 'c2pa_online' ? c2paOnline : counts.provenance[value];
    say(count, texts.number(images));
    label.hidden = value === 'c2pa_online' && images === 0;
  }
  // There is nothing to filter until the Scan ends.
  el.statusFilter.disabled = running !== null;
  el.provenanceFilter.disabled = running !== null;
  el.provenanceAndTools.hidden = total === 0;
  el.download.hidden = running !== null || total === 0;
  sayIf(c2paOnline > 0, 'provenance-online', texts.provenanceCounts.online(texts.number(c2paOnline)));

  const tools = topTools(counts);
  el.tools.hidden = tools.length === 0;
  el.tools.replaceChildren(...tools.map(([tool, images]) => toolItem(tool, images)));
  say(element('tools-meaning', HTMLElement), tools.length > 0 ? texts.toolCounts.meaning : texts.toolCounts.none);

  sayIf(isPartial, 'partial', texts.partialReport);
  sayIf(!running && total === 0, 'no-images', texts.noImages);
  sayIf(unreadableFolders > 0, 'folders-not-read', `${texts.foldersNotRead}: ${texts.number(unreadableFolders)}`);
}

function toolItem(tool: string, images: number): HTMLLIElement {
  const item = document.createElement('li');
  const count = document.createElement('strong');
  count.textContent = texts.number(images);
  item.append(`${tool} `, count);
  return item;
}

/** Whether both filters let an image through. */
function isChosen({ result }: ScannedImage): boolean {
  if (status !== null && result.status !== status) return false;
  if (provenance === null) return true;
  return provenance === 'c2pa_online' ? isC2paOnline(result) : combinationOf(result) === provenance;
}

/** The table: one page of the images that both filters let through. */
function renderImages(): void {
  const all = report?.images ?? [];
  el.images.hidden = all.length === 0;
  const chosen = all.filter(isChosen);
  const first = page * PAGE_SIZE;
  const shown = chosen.slice(first, first + PAGE_SIZE);
  const isLastPage = first + PAGE_SIZE >= chosen.length;

  const { number, page: words } = texts;
  const range = words.range(number(first + 1), number(first + shown.length), number(chosen.length));
  say(el.range, all.length === 0 ? '' : shown.length === 0 ? words.noneWithFilters : range);
  el.pageButtons.hidden = chosen.length <= PAGE_SIZE;
  // Not `disabled`, which would drop the focus of whoever reaches the first or last page.
  el.previous.ariaDisabled = String(page === 0);
  el.next.ariaDisabled = String(isLastPage);
  el.table.hidden = shown.length === 0;
  element('open-details', HTMLElement).hidden = shown.length === 0;
  el.rows.replaceChildren(...shown.map(rowFor));
}

function rowFor(image: ScannedImage): HTMLTableRowElement {
  const { path, result } = image;
  const row = document.createElement('tr');

  const file = document.createElement('th');
  file.scope = 'row';
  file.translate = false;
  // Isolated and only ever set as text: a file name is hostile input.
  const name = document.createElement('bdi');
  name.textContent = printable(path);
  const open = document.createElement('button');
  open.type = 'button';
  open.ariaHasPopup = 'dialog';
  open.append(name);
  open.addEventListener('click', () => openDetails(image, open));
  file.append(open);

  const cell = document.createElement('td');
  const label = document.createElement('span');
  label.className = 'status';
  label.dataset.status = result.status;
  label.textContent = texts.statuses[result.status];
  cell.append(label);
  for (const text of [errorText(texts, result), isC2paOnline(result) ? texts.provenanceCounts.onlineFile : null]) {
    if (text === null) continue;
    const note = document.createElement('p');
    note.textContent = text;
    cell.append(note);
  }

  row.append(file, cell);
  return row;
}

/** Shows why an image has its status. Closing it goes back to the button it was opened from. */
function openDetails({ path, result }: ScannedImage, opener: HTMLButtonElement): void {
  el.detailsContent.replaceChildren(contentOf(texts, path, result));
  el.details.showModal();
  // It keeps the scroll position of the image shown before, and the title, always in view, would not bring it back.
  el.details.scrollTop = 0;
  // The start of what is to be read, and not the first button.
  el.detailsTitle.focus();
  // Not left to the browser: a click gives a button no focus in WebKit, so there it would have none to go back to.
  el.details.addEventListener('close', () => opener.focus(), { once: true });
}

/** Sets a text only when it changes, so that a live region does not repeat itself. */
function say(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}

function list(id: string, items: readonly string[]): void {
  const lines = items.map((text) => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  });
  element(id, HTMLElement).replaceChildren(...lines);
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

el.downloadCsv.addEventListener('click', () => {
  if (!report) return;
  const { csvFile, partialCsvFile } = texts.page;
  downloadCsv(texts, report.images, report.isPartial ? partialCsvFile : csvFile);
});

el.closeDetails.addEventListener('click', () => el.details.close());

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
