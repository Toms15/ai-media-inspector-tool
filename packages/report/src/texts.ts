import type { DetectedStatus, ErrorReason } from '@ai-media-inspector/core';
import type { Reading } from './reading.ts';

/** The languages every text exists in. */
export type Language = 'en' | 'it';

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
  /** What only the command says. */
  readonly command: {
    readonly usage: string;
    readonly unknownOption: (option: string) => string;
    readonly notFound: (path: string) => string;
    readonly notFileOrFolder: (path: string) => string;
  };
}

/*
 * Statuses, warnings and, where it has one, error reasons are the plugin's own
 * words (its Wording, ErrorText and HowItWorksPage, and its Italian translation).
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
  command: {
    usage: 'Usage: aimi scan [--all] <file or folder>...',
    unknownOption: (option) => `Unknown option: ${option}`,
    notFound: (path) => `Not found: ${path}`,
    notFileOrFolder: (path) => `Not a file or a folder: ${path}`,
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
  command: {
    usage: 'Uso: aimi scan [--all] <file o cartella>...',
    unknownOption: (option) => `Opzione sconosciuta: ${option}`,
    notFound: (path) => `Non trovato: ${path}`,
    notFileOrFolder: (path) => `Non è un file né una cartella: ${path}`,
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
