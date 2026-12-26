import type {
  C2paProvenance,
  Confidence,
  Container,
  DetectedStatus,
  ErrorReason,
  Scope,
  SignalKind,
  SignatureState,
} from '@ai-media-inspector/core';
import type { Reading } from './reading.ts';

/** The languages every text exists in. */
export type Language = 'en' | 'it';

/** The names of the CSV's columns, in their order. */
export type CsvColumns = readonly [
  file: string,
  status: string,
  statusCode: string,
  error: string,
  iptc: string,
  c2pa: string,
  signature: string,
  aiTool: string,
  decidingSignal: string,
  confidence: string,
  rulesVersion: string,
];

/** Every user-facing text. A key missing in one language fails the typecheck. */
export interface Texts {
  readonly statuses: Readonly<Record<DetectedStatus, string>>;
  /** Why a file could not be read in full, as a sentence. */
  readonly errorReasons: Readonly<Record<ErrorReason, string>>;
  readonly partialRead: (reason: string) => string;
  readonly imagesByStatus: string;
  readonly total: string;
  /** Said when the total is 0. It must hold for a partial Report and beside unreadable folders too. */
  readonly noImages: string;
  readonly number: (value: number) => string;
  readonly noMarkerWarning: string;
  readonly partialReport: string;
  readonly folderNotRead: string;
  readonly foldersNotRead: string;
  readonly rulesVersion: (version: string) => string;
  readonly signalKinds: Readonly<Record<SignalKind, string>>;
  /** `png_property` is named before the core has it: it comes with #63. */
  readonly containers: Readonly<Record<Container | 'png_property', string>>;
  readonly scopes: Readonly<Record<Scope, string>>;
  readonly confidences: Readonly<Record<Confidence, string>>;
  readonly signatures: Readonly<Record<SignatureState, string>>;
  /** Which provenance metadata a file has, never that it declares AI. */
  readonly provenance: {
    readonly iptcPresent: string;
    readonly c2pa: Readonly<Record<Exclude<C2paProvenance['presence'], 'none'>, string>>;
    readonly c2paUnreadable: string;
    readonly noneFound: string;
    readonly notKnown: string;
  };
  readonly csvColumns: CsvColumns;
  /** What only the command says. */
  readonly command: {
    readonly usage: string;
    /** What `--help` says after the usage. */
    readonly help: string;
    readonly jsonOrCsv: string;
    readonly unknownOption: (option: string) => string;
    readonly notFound: (path: string) => string;
    readonly notFileOrFolder: (path: string) => string;
  };
  /** What only the web page says. Its numbers come already formatted. */
  readonly page: {
    readonly language: string;
    readonly intro: string;
    readonly chooseFolder: string;
    readonly chooseFiles: string;
    readonly dropHint: string;
    /** Browsers ask to confirm an "upload" when a folder is chosen. */
    readonly uploadPrompt: string;
    readonly privacy: string;
    readonly resultLost: string;
    readonly listing: string;
    readonly filesRead: (read: string, total: string) => string;
    readonly percentRead: (percent: string) => string;
    readonly cancel: string;
    readonly cancelling: string;
    readonly complete: (images: string) => string;
    readonly cancelled: (images: string) => string;
    readonly report: string;
    readonly allImages: string;
    readonly images: string;
    readonly range: (first: string, last: string, total: string) => string;
    readonly noneWithStatus: string;
    readonly previous: string;
    readonly next: string;
    readonly file: string;
    readonly status: string;
  };
}

/*
 * Statuses, warnings, the words of the CSV and, where it has one, error reasons
 * are the plugin's own (its Wording, ScanPage, ErrorText and HowItWorksPage, and
 * its Italian translation).
 */

const en: Texts = {
  statuses: {
    generated: 'Generated with AI',
    edited: 'Edited with AI',
    review: 'Needs review',
    no_marker: 'No marker found',
    unsupported: 'Unsupported format',
    error: 'Analysis error',
  },
  errorReasons: {
    empty_file: 'The file is empty.',
    unreadable_file: 'The file could not be read.',
    over_limit: 'The metadata is larger than the analysis limit.',
    damaged_structure: 'The file structure is corrupt.',
    damaged_xmp: 'The XMP metadata is corrupt.',
    damaged_exif: 'The EXIF metadata is corrupt.',
    damaged_iptc: 'The IPTC metadata is corrupt.',
    damaged_c2pa: 'The C2PA manifest store is corrupt.',
    several_c2pa_stores: 'The file has more than one C2PA manifest store.',
    unexpected: 'The analysis failed unexpectedly.',
  },
  partialRead: (reason) => `Partial read: ${reason}`,
  imagesByStatus: 'Images by status',
  total: 'Total',
  noImages: 'No images were found in what was read.',
  number: (value) => value.toLocaleString('en'),
  noMarkerWarning: '“No marker found” never means the image is not AI.',
  partialReport: 'Partial report: the scan was interrupted, and what it had not reached yet is not counted.',
  folderNotRead: 'Folder not read',
  foldersNotRead: 'Folders that could not be read, whose images are not counted',
  rulesVersion: (version) => `Rules version: ${version}`,
  signalKinds: {
    digital_source_type: 'Digital Source Type',
    aigc_label: 'AIGC label',
    generation_parameters: 'Generation parameters',
    iptc_ai_field: 'IPTC AI field',
    known_generator: 'Known generator name',
    ai_mention: 'AI mention in free text',
    iptc_ai_information: 'IPTC AI field (information only)',
    ai_disclosure: 'C2PA AI disclosure (information only)',
    declared_watermark: 'Watermark declared in the Content Credentials (information only)',
  },
  containers: {
    xmp: 'XMP',
    exif: 'EXIF',
    iptc: 'IPTC',
    c2pa: 'C2PA manifest',
    png_text: 'PNG text chunk',
    png_property: 'PNG property chunk',
    jpeg_comment: 'JPEG comment',
  },
  scopes: {
    active: 'This file',
    parent_of: 'Ingredient: the file is an edit of it',
    component_of: 'Ingredient: placed into the file',
    ingredient: 'Ingredient: relationship unknown',
  },
  confidences: { high: 'High', medium: 'Medium', low: 'Low' },
  signatures: {
    unsigned: 'No signature',
    not_verified: 'Not verified',
    valid: 'Valid',
    untrusted: 'Valid, issuer not verified',
    invalid: 'Invalid',
  },
  provenance: {
    iptcPresent: 'Present',
    c2pa: {
      embedded: 'Present (provenance information, not a sign of AI by itself)',
      remote_reference: 'Reference to a remote manifest, not retrieved or verified',
    },
    c2paUnreadable: 'Present, not readable',
    noneFound: 'None found',
    notKnown: 'Not known',
  },
  csvColumns: [
    ...(['File', 'Status', 'Status code', 'Error', 'IPTC', 'C2PA'] as const),
    ...(['Signature', 'AI tool', 'Deciding signal', 'Confidence', 'Rules version'] as const),
  ],
  command: {
    usage: 'Usage: aimi scan [--all] [--json | --csv] <file or folder>...',
    help: `\
Finds the AI-generation markers that image files declare in their metadata.

Options:
  --all   List every image, and not only those that need a look
  --json  Print every image as JSON, for scripts: the same in every language
  --csv   Print every image as CSV, for a spreadsheet
  --help  Show this help

With --json and --csv, warnings go to standard error. To save the Report:
  aimi scan --csv photos > report.csv`,
    jsonOrCsv: 'Use either --json or --csv, not both.',
    unknownOption: (option) => `Unknown option: ${option}`,
    notFound: (path) => `Not found: ${path}`,
    notFileOrFolder: (path) => `Not a file or a folder: ${path}`,
  },
  page: {
    language: 'Language',
    intro: 'Find the AI-generation markers that image files declare in their metadata.',
    chooseFolder: 'Choose a folder',
    chooseFiles: 'Choose files',
    dropHint: 'Or drop files and folders anywhere on this page.',
    uploadPrompt: 'Your browser may call this an “upload”. Nothing is sent: it only lets this page read the files.',
    privacy: 'Your files never leave this device. They are read in your browser, and once loaded this page makes no network requests.',
    resultLost: 'Nothing is saved. If you close or reload this tab, you lose the result.',
    listing: 'Listing the files…',
    filesRead: (read, total) => `Files read: ${read} of ${total}`,
    percentRead: (percent) => `${percent}% of the files read.`,
    cancel: 'Cancel scan',
    cancelling: 'Cancelling after the current file…',
    complete: (images) => `Scan complete. Images: ${images}.`,
    cancelled: (images) => `Scan cancelled. Images: ${images}.`,
    report: 'Report',
    allImages: 'All images',
    images: 'Images',
    range: (first, last, total) => `Images ${first}–${last} of ${total}`,
    noneWithStatus: 'No images with this status.',
    previous: 'Previous',
    next: 'Next',
    file: 'File',
    status: 'Status',
  },
};

const it: Texts = {
  statuses: {
    generated: 'Generata con IA',
    edited: 'Modificata con IA',
    review: 'Da verificare',
    no_marker: 'Nessun marcatore trovato',
    unsupported: 'Formato non supportato',
    error: 'Errore di analisi',
  },
  errorReasons: {
    empty_file: 'Il file è vuoto.',
    unreadable_file: 'Non è stato possibile leggere il file.',
    over_limit: 'I metadati superano il limite dell’analisi.',
    damaged_structure: 'La struttura del file è danneggiata.',
    damaged_xmp: 'I metadati XMP sono danneggiati.',
    damaged_exif: 'I metadati EXIF sono danneggiati.',
    damaged_iptc: 'I metadati IPTC sono danneggiati.',
    damaged_c2pa: 'L’archivio di manifest C2PA è danneggiato.',
    several_c2pa_stores: 'Il file ha più di un archivio di manifest C2PA.',
    unexpected: 'L’analisi non è riuscita per un errore imprevisto.',
  },
  partialRead: (reason) => `Lettura parziale: ${reason}`,
  imagesByStatus: 'Immagini per stato',
  total: 'Totale',
  noImages: 'Nessuna immagine trovata in ciò che è stato letto.',
  number: (value) => value.toLocaleString('it'),
  noMarkerWarning: '“Nessun marcatore trovato” non significa mai che l’immagine non sia IA.',
  partialReport: 'Report parziale: la scansione è stata interrotta e ciò che non aveva ancora raggiunto non è contato.',
  folderNotRead: 'Cartella non letta',
  foldersNotRead: 'Cartelle che non è stato possibile leggere, le cui immagini non sono contate',
  rulesVersion: (version) => `Versione delle regole: ${version}`,
  signalKinds: {
    digital_source_type: 'Digital Source Type',
    aigc_label: 'Etichetta AIGC',
    generation_parameters: 'Parametri di generazione',
    iptc_ai_field: 'Campo IA IPTC',
    known_generator: 'Nome di un generatore noto',
    ai_mention: 'Menzione dell’IA nel testo libero',
    iptc_ai_information: 'Campo IA IPTC (solo informativo)',
    ai_disclosure: 'Dichiarazione IA C2PA (solo informativa)',
    declared_watermark: 'Watermark dichiarato nelle Content Credentials (solo informativo)',
  },
  containers: {
    xmp: 'XMP',
    exif: 'EXIF',
    iptc: 'IPTC',
    c2pa: 'Manifest C2PA',
    png_text: 'Chunk di testo PNG',
    png_property: 'Chunk di proprietà PNG',
    jpeg_comment: 'Commento JPEG',
  },
  scopes: {
    active: 'Questo file',
    parent_of: 'Ingrediente: il file ne è una modifica',
    component_of: 'Ingrediente: inserito nel file',
    ingredient: 'Ingrediente: relazione sconosciuta',
  },
  confidences: { high: 'Alta', medium: 'Media', low: 'Bassa' },
  signatures: {
    unsigned: 'Nessuna firma',
    not_verified: 'Non verificata',
    valid: 'Valida',
    untrusted: 'Valida, emittente non verificato',
    invalid: 'Non valida',
  },
  provenance: {
    iptcPresent: 'Presente',
    c2pa: {
      embedded: 'Presente (informazione sulla provenienza, da sola non indica IA)',
      remote_reference: 'Riferimento a un manifest remoto, non recuperato né verificato',
    },
    c2paUnreadable: 'Presente, non leggibile',
    noneFound: 'Nessuno trovato',
    notKnown: 'Non noto',
  },
  csvColumns: [
    ...(['File', 'Stato', 'Codice stato', 'Errore', 'IPTC', 'C2PA'] as const),
    ...(['Firma', 'Strumento IA', 'Segnale decisivo', 'Affidabilità', 'Versione delle regole'] as const),
  ],
  command: {
    usage: 'Uso: aimi scan [--all] [--json | --csv] <file o cartella>...',
    help: `\
Trova i marcatori di generazione con IA che i file immagine dichiarano nei metadati.

Opzioni:
  --all   Elenca tutte le immagini, non solo quelle da guardare
  --json  Scrive tutte le immagini in JSON, per gli script: uguale in ogni lingua
  --csv   Scrive tutte le immagini in CSV, per un foglio di calcolo
  --help  Mostra questo aiuto

Con --json e --csv gli avvisi vanno nello standard error. Per salvare il Report:
  aimi scan --csv foto > report.csv`,
    jsonOrCsv: 'Usa --json oppure --csv, non entrambi.',
    unknownOption: (option) => `Opzione sconosciuta: ${option}`,
    notFound: (path) => `Non trovato: ${path}`,
    notFileOrFolder: (path) => `Non è un file né una cartella: ${path}`,
  },
  page: {
    language: 'Lingua',
    intro: 'Trova i marcatori di generazione con IA che i file immagine dichiarano nei metadati.',
    chooseFolder: 'Scegli una cartella',
    chooseFiles: 'Scegli dei file',
    dropHint: 'Oppure trascina file e cartelle in un punto qualsiasi della pagina.',
    uploadPrompt: 'Il browser potrebbe parlare di “caricamento”. Non viene inviato nulla: permette solo a questa pagina di leggere i file.',
    privacy: 'I tuoi file non lasciano mai questo dispositivo. Vengono letti nel browser e, una volta caricata, la pagina non fa richieste di rete.',
    resultLost: 'Non viene salvato nulla. Se chiudi o ricarichi questa scheda, perdi il risultato.',
    listing: 'Elenco dei file in corso…',
    filesRead: (read, total) => `File letti: ${read} su ${total}`,
    percentRead: (percent) => `Letto il ${percent}% dei file.`,
    cancel: 'Annulla scansione',
    cancelling: 'Annullamento dopo il file in corso…',
    complete: (images) => `Scansione completata. Immagini: ${images}.`,
    cancelled: (images) => `Scansione annullata. Immagini: ${images}.`,
    report: 'Report',
    allImages: 'Tutte le immagini',
    images: 'Immagini',
    range: (first, last, total) => `Immagini ${first}–${last} su ${total}`,
    noneWithStatus: 'Nessuna immagine con questo stato.',
    previous: 'Precedenti',
    next: 'Successive',
    file: 'File',
    status: 'Stato',
  },
};

export const TEXTS: Readonly<Record<Language, Texts>> = { en, it };

/** The language for a locale, such as `it-CH` or `it_IT.UTF-8`: English unless it is Italian. */
export function languageOf(locale: string): Language {
  return locale.toLowerCase().split(/[-_.@]/)[0] === 'it' ? 'it' : 'en';
}

/** Why a file could not be read, or not in full; null when it was. */
export function errorText(texts: Texts, { error, error_reason: reason }: Reading): string | null {
  if (reason === null) return null;
  const sentence = texts.errorReasons[reason];
  return error === 'partial_read' ? texts.partialRead(sentence) : sentence;
}
