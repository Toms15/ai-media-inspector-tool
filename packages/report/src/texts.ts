import type {
  AiSourceType,
  C2paProvenance,
  Confidence,
  Container,
  DetectedStatus,
  ErrorReason,
  Scope,
  SignalKind,
  SignatureState,
} from '@imprinta/core';
import type { Declaration, ProvenanceCombination } from './provenance.ts';
import type { Reading } from './reading.ts';
import type { InformationReason } from './signal-groups.ts';

/** The tool's full name, the same in every language. */
export const TOOL_NAME = 'Imprinta – AI Image Provenance';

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
  readonly containers: Readonly<Record<Container, string>>;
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
  /** What IPTC or C2PA says of one image. */
  readonly declarations: Readonly<Record<Declaration, string>>;
  readonly csvColumns: CsvColumns;
  /** The counts by provenance metadata, and what they do not mean. */
  readonly provenanceCounts: {
    readonly title: string;
    readonly combinations: Readonly<Record<ProvenanceCombination, string>>;
    readonly meaning: string;
    readonly online: (images: string) => string;
    /** Said under the name of each file it is true of. */
    readonly onlineFile: string;
  };
  /** The AI tools mentioned in most images. */
  readonly toolCounts: {
    readonly title: string;
    /** It says how many are listed and in what order: that of `topTools`. */
    readonly meaning: string;
    readonly none: string;
  };
  /** Why one image has its status. */
  readonly details: {
    readonly labels: {
      readonly file: string;
      readonly status: string;
      readonly confidence: string;
      readonly iptc: string;
      readonly c2pa: string;
      readonly remoteAddress: string;
      readonly signature: string;
      readonly software: string;
      readonly aiTools: string;
      readonly skippedText: string;
      readonly value: string;
      readonly means: string;
      readonly where: string;
      readonly note: string;
    };
    /** What a status means, where the word alone could mislead. */
    readonly statusMeanings: Readonly<Record<DetectedStatus, string | null>>;
    readonly explanations: {
      readonly remote: string;
      readonly unreadable: string;
      /** In place of `unreadable` when what was read declares AI. */
      readonly partlyRead: string;
      readonly notVerified: string;
      readonly aiTools: string;
      readonly skippedText: string;
    };
    readonly groups: {
      readonly deciding: string;
      readonly confirmations: string;
      readonly traces: string;
      readonly information: string;
    };
    /** What each kind of Signal is, for who does not know its name. */
    readonly signalMeanings: Readonly<Record<SignalKind, string>>;
    /** What the Digital Source Types that are an AI Marker mean: IPTC's own definitions, in short. */
    readonly sourceTypes: Readonly<Record<AiSourceType, string>>;
    readonly values: {
      readonly aigcGenerated: string;
      readonly aigcUncertain: string;
      readonly unnamedWatermark: string;
      readonly disclosureWithoutDetails: string;
      readonly blank: string;
    };
    readonly reasons: Readonly<Record<Exclude<InformationReason, 'conflict'>, string>> & {
      readonly conflict: (status: string) => string;
    };
  };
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
    readonly noneWithFilters: string;
    readonly clearFilters: string;
    readonly previous: string;
    readonly next: string;
    readonly file: string;
    readonly status: string;
    /** The filter for the images that `provenanceCounts.online` counts. */
    readonly onlineOnly: string;
    readonly downloadCsv: string;
    readonly csvHolds: string;
    /** The name of the downloaded file. It never has text of an image in it. */
    readonly csvFile: string;
    /** The same, of a partial Report: nothing in the CSV itself says so. */
    readonly partialCsvFile: string;
    readonly openDetails: string;
    readonly imageDetails: string;
    readonly close: string;
    readonly thirdPartyLicences: string;
    readonly howItWorks: {
      readonly title: string;
      readonly readTitle: string;
      readonly read: readonly [metadata: string, places: string, names: string, formats: string];
      readonly limitsTitle: string;
      /** The page says `noMarkerWarning` and `details.explanations.notVerified` with them. */
      readonly limits: readonly [status: string, pixels: string, lost: string, online: string, compliance: string];
    };
  };
}

/*
 * Statuses, warnings, the words of the CSV and, where it has one, error reasons
 * are the plugin's own (its Wording, ScanPage, ErrorText and HowItWorksPage, and
 * its Italian translation). The details and the counts start from its words too,
 * said more plainly where they ask the reader to know the terms.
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
  declarations: {
    declares_ai: 'Declares AI',
    asks_for_review: 'Present, does not clearly declare AI',
    present: 'Present, does not declare AI',
    disclosure: 'Present, with an AI disclosure (information only: it is not used to set the status)',
    unreadable: 'Present, not readable: whether it declares AI is not known',
    remote: 'Only online, not read: whether it declares AI is not known',
    absent: 'None found',
    unknown: 'Not known: the file was not read in full',
  },
  provenanceCounts: {
    title: 'Images by provenance metadata',
    combinations: {
      iptc_and_c2pa: 'IPTC and C2PA',
      iptc_only: 'IPTC only',
      c2pa_only: 'C2PA only',
      neither: 'Neither IPTC nor C2PA',
    },
    meaning:
      'These counts say that the metadata is there, not that it declares AI: cameras and editing software write it too. “Neither IPTC nor C2PA” does not mean an image is not AI. Images not supported, not fully read, or whose IPTC Digital Source Type, or the XMP that may hold it, could not be read are not counted there.',
    online: (images) =>
      `C2PA online only: ${images}. The file only points to Content Credentials kept online, which were not read and may say more: check them with a tool that reads Content Credentials online. These images are already counted above.`,
    onlineFile: 'Content Credentials only online, not read.',
  },
  toolCounts: {
    title: 'AI tools mentioned in the metadata',
    meaning:
      'Up to ten of the known AI tools: those mentioned in most images first, then by name. A name does not prove that the tool was used. An image counts once for each tool it mentions.',
    none: 'No AI tool name was found in what was read. This does not mean that no AI was used.',
  },
  details: {
    labels: {
      file: 'File',
      status: 'Status',
      confidence: 'Confidence',
      iptc: 'IPTC (Digital Source Type)',
      c2pa: 'C2PA (Content Credentials)',
      remoteAddress: 'Address written in the file',
      signature: 'Signature',
      software: 'Software named',
      aiTools: 'AI tools mentioned',
      skippedText: 'Metadata not read',
      value: 'Value',
      means: 'Means',
      where: 'Where',
      note: 'Note',
    },
    statusMeanings: {
      generated: null,
      edited: null,
      review:
        'The deciding signal points to a possible use of AI, but does not clearly say that the image was generated or edited with it: a person should check.',
      no_marker: 'This does not mean the image was made without AI: metadata is often missing or removed.',
      unsupported: 'This tool reads JPEG, PNG, WebP, AVIF and HEIC images. It did not look for markers in this file.',
      error: null,
    },
    explanations: {
      remote:
        'The file says that it has Content Credentials kept online. This tool did not read them, because it makes no network request. They may say more, for example whether AI was used: check them with a tool that reads Content Credentials online.',
      unreadable:
        'The file holds Content Credentials that this tool could not read in full. This can happen when they are compressed, damaged or in more than one store, or when the metadata is over a limit of this tool. They may say more, for example whether AI was used.',
      partlyRead:
        'The file holds Content Credentials that this tool could not read in full. This can happen when they are compressed, damaged or in more than one store, or when the metadata is over a limit of this tool. They may say more.',
      notVerified: 'This tool does not check the signature: what the Content Credentials say could have been altered.',
      aiTools: 'A name does not prove that the tool was used.',
      skippedText: 'It could not be read and was skipped. An AI marker in it would not be listed here.',
    },
    groups: {
      deciding: 'Deciding signal (it gives the status)',
      confirmations: 'Confirmations (other AI markers, not in conflict with the status)',
      traces: 'Other AI traces (they did not decide the status)',
      information: 'Other information (it does not count towards the status)',
    },
    signalMeanings: {
      digital_source_type: 'The standard field that says how an image was made.',
      aigc_label: 'The label for AI content that Chinese providers write, under a national standard.',
      generation_parameters:
        'The settings that an AI image generator saves in the file. They can hold the prompt, so only the name of their field is shown.',
      iptc_ai_field: 'A field about the AI system used, or its prompt, is filled in. Only the name of the field is shown.',
      known_generator: 'The name of an AI tool, in a field that says which software was used.',
      ai_mention:
        'The name of an AI tool, or a phrase about AI, in a text that a person may have written. It does not prove that AI was used.',
      iptc_ai_information:
        'A field about the version of an AI system, or the writer of a prompt, is filled in. Only the name of the field is shown.',
      ai_disclosure: 'What the Content Credentials add about the AI model used, or about human oversight.',
      declared_watermark:
        'The Content Credentials say that an invisible watermark was added. This tool does not look for it in the pixels, and it does not mean the image is AI: photos can carry one too.',
    },
    sourceTypes: {
      trainedAlgorithmicMedia: 'Created using generative AI',
      compositeWithTrainedAlgorithmicMedia: 'Edited using generative AI',
      compositeSynthetic: 'Made of several elements, at least one of them from generative AI',
      composite: 'Made of several elements, which may or may not come from generative AI',
      virtualRecording: 'Live recording of a virtual event, based on generative AI, on captured elements or on both',
      trainedAlgorithmicData: 'Data, not media, produced by a trained model',
    },
    values: {
      aigcGenerated: 'States generated or synthesised content',
      aigcUncertain: 'Does not state generated content with certainty, or cannot be read',
      unnamedWatermark: 'Algorithm not named',
      disclosureWithoutDetails: 'Present, without details',
      blank: '(blank)',
    },
    reasons: {
      information_only: 'Never used to set the status',
      not_a_marker: 'This value is not an AI marker',
      invalid_signature: 'Not counted: the signature of the C2PA manifest is invalid',
      conflict: (status) => `Conflicts with the status: ${status}`,
    },
  },
  csvColumns: [
    ...(['File', 'Status', 'Status code', 'Error', 'IPTC', 'C2PA'] as const),
    ...(['Signature', 'AI tool', 'Deciding signal', 'Confidence', 'Rules version'] as const),
  ],
  command: {
    usage: 'Usage: imprinta scan [--all] [--json | --csv] <file or folder>...',
    help: `\
Finds the AI-generation markers that image files declare in their metadata.

Options:
  --all      List every image, and not only those that need a look or have
             Content Credentials only online
  --json     Print every image as JSON, for scripts: the same in every language
  --csv      Print every image as CSV, for a spreadsheet
  --help     Show this help
  --version  Show the version

To see why one image has its status, name that file alone:
  imprinta scan photo.jpg

With --json and --csv, warnings go to standard error. To save the Report:
  imprinta scan --csv photos > report.csv`,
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
    noneWithFilters: 'No images match these filters.',
    clearFilters: 'Clear filters',
    previous: 'Previous',
    next: 'Next',
    file: 'File',
    status: 'Status',
    onlineOnly: 'C2PA online only',
    downloadCsv: 'Download CSV',
    csvHolds: 'The CSV has every image of this Report, whatever the filters.',
    csvFile: 'imprinta-report.csv',
    partialCsvFile: 'imprinta-report-partial.csv',
    openDetails: 'Choose a file name to see why the image has its status.',
    imageDetails: 'Image details',
    close: 'Close',
    thirdPartyLicences: 'Third-party licences (opens in a new tab)',
    howItWorks: {
      title: 'How it works',
      readTitle: 'What is read',
      read: [
        'This tool reads the metadata stored in each image file and looks for markers: what says, or may suggest, that the image was generated or edited with AI.',
        'It looks in the IPTC fields, in the Content Credentials (C2PA), in the label that Chinese providers write (AIGC), in the settings that AI image generators save, in the fields that say which software was used, and in texts such as titles, descriptions and comments.',
        'The name of an AI tool, or a phrase about AI, never confirms AI on its own: at most it gives “Needs review”, so that a person looks at the image.',
        'It reads JPEG, PNG, WebP, AVIF and HEIC images. Any other file is shown as “Unsupported format” only if its name has a known image extension, such as .gif or .tiff; the rest are left out of the Report.',
      ],
      limitsTitle: 'What it cannot tell',
      limits: [
        'A status is only as good as the metadata the file still carries.',
        'This tool reads metadata only. It never looks at the pixels, so it cannot see invisible watermarks such as SynthID: it only reports one that the Content Credentials declare.',
        'Metadata is easily lost: many apps and sites remove it. An image made with AI can carry no marker at all.',
        'Some files only point to Content Credentials kept online. This tool does not read them, and they may say more.',
        'This tool does not guarantee compliance with the EU AI Act: whoever publishes an image remains responsible for it.',
      ],
    },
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
  declarations: {
    declares_ai: 'Dichiara IA',
    asks_for_review: 'Presente, non dichiara chiaramente IA',
    present: 'Presente, non dichiara IA',
    disclosure: 'Presente, con una dichiarazione IA (solo informativa: non è usata per determinare lo stato)',
    unreadable: 'Presente, non leggibile: non è noto se dichiari IA',
    remote: 'Solo online, non letto: non è noto se dichiari IA',
    absent: 'Nessuno trovato',
    unknown: 'Non noto: il file non è stato letto per intero',
  },
  provenanceCounts: {
    title: 'Immagini per metadati di provenienza',
    combinations: {
      iptc_and_c2pa: 'IPTC e C2PA',
      iptc_only: 'Solo IPTC',
      c2pa_only: 'Solo C2PA',
      neither: 'Né IPTC né C2PA',
    },
    meaning:
      'Questi conteggi dicono che i metadati ci sono, non che dichiarano IA: li scrivono anche fotocamere e programmi di fotoritocco. “Né IPTC né C2PA” non significa che un’immagine non sia IA. In quella voce non sono contate le immagini non supportate, non lette per intero o di cui non si è potuto leggere l’IPTC Digital Source Type o i dati XMP che potrebbero contenerlo.',
    online: (images) =>
      `C2PA solo online: ${images}. Il file rimanda soltanto a Content Credentials conservate online, che non sono state lette e potrebbero dire altro: controllale con uno strumento che legge le Content Credentials online. Queste immagini sono già contate sopra.`,
    onlineFile: 'Content Credentials solo online, non lette.',
  },
  toolCounts: {
    title: 'Strumenti IA menzionati nei metadati',
    meaning:
      'Fino a dieci tra gli strumenti IA conosciuti: prima quelli menzionati in più immagini, poi in ordine di nome. Un nome non prova che lo strumento sia stato usato. Un’immagine conta una volta per ogni strumento che menziona.',
    none: 'In ciò che è stato letto non è stato trovato alcun nome di strumento IA. Questo non significa che non sia stata usata l’IA.',
  },
  details: {
    labels: {
      file: 'File',
      status: 'Stato',
      confidence: 'Affidabilità',
      iptc: 'IPTC (Digital Source Type)',
      c2pa: 'C2PA (Content Credentials)',
      remoteAddress: 'Indirizzo scritto nel file',
      signature: 'Firma',
      software: 'Software indicato',
      aiTools: 'Strumenti IA menzionati',
      skippedText: 'Metadati non letti',
      value: 'Valore',
      means: 'Significa',
      where: 'Dove',
      note: 'Nota',
    },
    statusMeanings: {
      generated: null,
      edited: null,
      review:
        'Il segnale decisivo fa pensare a un possibile uso dell’IA, ma non dice chiaramente che l’immagine sia stata generata o modificata con l’IA: serve il controllo di una persona.',
      no_marker:
        'Questo non significa che l’immagine sia stata creata senza IA: spesso i metadati mancano o sono stati rimossi.',
      unsupported:
        'Questo strumento legge immagini JPEG, PNG, WebP, AVIF e HEIC. In questo file non ha cercato marcatori.',
      error: null,
    },
    explanations: {
      remote:
        'Il file dice di avere Content Credentials conservate online. Questo strumento non le ha lette, perché non fa richieste di rete. Potrebbero dire altro, per esempio se è stata usata l’IA: controllale con uno strumento che legge le Content Credentials online.',
      unreadable:
        'Il file contiene Content Credentials che questo strumento non ha potuto leggere per intero. Può succedere quando sono compresse, danneggiate o in più di un archivio, oppure quando i metadati superano un limite di questo strumento. Potrebbero dire altro, per esempio se è stata usata l’IA.',
      partlyRead:
        'Il file contiene Content Credentials che questo strumento non ha potuto leggere per intero. Può succedere quando sono compresse, danneggiate o in più di un archivio, oppure quando i metadati superano un limite di questo strumento. Potrebbero dire altro.',
      notVerified:
        'Questo strumento non controlla la firma: ciò che dicono le Content Credentials potrebbe essere stato alterato.',
      aiTools: 'Un nome non prova che lo strumento sia stato usato.',
      skippedText:
        'Non è stato possibile leggerli e sono stati saltati. Un eventuale marcatore IA al loro interno non comparirebbe qui.',
    },
    groups: {
      deciding: 'Segnale decisivo (determina lo stato)',
      confirmations: 'Conferme (altri marcatori IA, non in conflitto con lo stato)',
      traces: 'Altre tracce di IA (non hanno deciso lo stato)',
      information: 'Altre informazioni (non contano per lo stato)',
    },
    signalMeanings: {
      digital_source_type: 'Il campo standard che dice come è stata creata un’immagine.',
      aigc_label: 'L’etichetta per i contenuti IA che i fornitori cinesi scrivono, secondo uno standard nazionale.',
      generation_parameters:
        'Le impostazioni che un generatore di immagini IA salva nel file. Possono contenere il prompt, quindi viene mostrato solo il nome del loro campo.',
      iptc_ai_field:
        'È compilato un campo sul sistema IA usato, o sul suo prompt. Viene mostrato solo il nome del campo.',
      known_generator: 'Il nome di uno strumento IA, in un campo che indica il software usato.',
      ai_mention:
        'Il nome di uno strumento IA, o una frase sull’IA, in un testo che può aver scritto una persona. Non prova che sia stata usata l’IA.',
      iptc_ai_information:
        'È compilato un campo sulla versione di un sistema IA, o su chi ha scritto un prompt. Viene mostrato solo il nome del campo.',
      ai_disclosure: 'Ciò che le Content Credentials aggiungono sul modello IA usato, o sul controllo umano.',
      declared_watermark:
        'Le Content Credentials dicono che è stato aggiunto un watermark invisibile. Questo strumento non lo cerca nei pixel e la sua presenza non significa che l’immagine sia IA: anche le fotografie possono averne uno.',
    },
    sourceTypes: {
      trainedAlgorithmicMedia: 'Creata con un’IA generativa',
      compositeWithTrainedAlgorithmicMedia: 'Modificata con un’IA generativa',
      compositeSynthetic: 'Composta da più elementi, di cui almeno uno creato da un’IA generativa',
      composite: 'Composta da più elementi, che possono venire o no da un’IA generativa',
      virtualRecording:
        'Registrazione dal vivo di un evento virtuale, basato su IA generativa, su elementi ripresi dal vero o su entrambi',
      trainedAlgorithmicData: 'Dati, non contenuti multimediali, prodotti da un modello addestrato',
    },
    values: {
      aigcGenerated: 'Dichiara un contenuto generato o sintetizzato',
      aigcUncertain: 'Non dichiara con certezza un contenuto generato, oppure è illeggibile',
      unnamedWatermark: 'Algoritmo non indicato',
      disclosureWithoutDetails: 'Presente, senza dettagli',
      blank: '(vuoto)',
    },
    reasons: {
      information_only: 'Mai usato per determinare lo stato',
      not_a_marker: 'Questo valore non è un marcatore IA',
      invalid_signature: 'Non conteggiato: la firma del manifest C2PA non è valida',
      conflict: (status) => `In conflitto con lo stato: ${status}`,
    },
  },
  csvColumns: [
    ...(['File', 'Stato', 'Codice stato', 'Errore', 'IPTC', 'C2PA'] as const),
    ...(['Firma', 'Strumento IA', 'Segnale decisivo', 'Affidabilità', 'Versione delle regole'] as const),
  ],
  command: {
    usage: 'Uso: imprinta scan [--all] [--json | --csv] <file o cartella>...',
    help: `\
Trova i marcatori di generazione con IA che i file immagine dichiarano nei metadati.

Opzioni:
  --all      Elenca tutte le immagini, non solo quelle da guardare o con
             Content Credentials solo online
  --json     Scrive tutte le immagini in JSON, per gli script: uguale in ogni lingua
  --csv      Scrive tutte le immagini in CSV, per un foglio di calcolo
  --help     Mostra questo aiuto
  --version  Mostra la versione

Per vedere perché un’immagine ha il suo stato, indica solo quel file:
  imprinta scan foto.jpg

Con --json e --csv gli avvisi vanno nello standard error. Per salvare il Report:
  imprinta scan --csv foto > report.csv`,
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
    noneWithFilters: 'Nessuna immagine corrisponde a questi filtri.',
    clearFilters: 'Rimuovi i filtri',
    previous: 'Precedenti',
    next: 'Successive',
    file: 'File',
    status: 'Stato',
    onlineOnly: 'C2PA solo online',
    downloadCsv: 'Scarica il CSV',
    csvHolds: 'Il CSV contiene tutte le immagini di questo Report, qualunque siano i filtri.',
    csvFile: 'imprinta-report.csv',
    partialCsvFile: 'imprinta-report-parziale.csv',
    openDetails: 'Scegli il nome di un file per vedere perché l’immagine ha il suo stato.',
    imageDetails: 'Dettagli dell’immagine',
    close: 'Chiudi',
    thirdPartyLicences: 'Licenze di terze parti (si apre in una nuova scheda)',
    howItWorks: {
      title: 'Come funziona',
      readTitle: 'Che cosa viene letto',
      read: [
        'Questo strumento legge i metadati contenuti in ogni file immagine e cerca i marcatori: ciò che dichiara, o può far pensare, che l’immagine sia stata generata o modificata con l’IA.',
        'Li cerca nei campi IPTC, nelle Content Credentials (C2PA), nell’etichetta che scrivono i fornitori cinesi (AIGC), nelle impostazioni salvate dai generatori di immagini IA, nei campi che indicano il software usato e in testi come titoli, descrizioni e commenti.',
        'Il nome di uno strumento IA, o una frase sull’IA, da solo non conferma mai l’IA: al massimo porta a “Da verificare”, perché una persona guardi l’immagine.',
        'Legge immagini JPEG, PNG, WebP, AVIF e HEIC. Un altro file compare come “Formato non supportato” solo se il suo nome ha un’estensione di immagine conosciuta, come .gif o .tiff; gli altri restano fuori dal Report.',
      ],
      limitsTitle: 'Che cosa non può dire',
      limits: [
        'Uno stato vale quanto i metadati che il file contiene ancora.',
        'Questo strumento legge solo i metadati. Non guarda mai i pixel, quindi non può vedere watermark invisibili come SynthID: segnala solo quello dichiarato dalle Content Credentials.',
        'I metadati si perdono facilmente: molte app e molti siti li rimuovono. Un’immagine creata con l’IA può non contenere alcun marcatore.',
        'Alcuni file rimandano soltanto a Content Credentials conservate online. Questo strumento non le legge, e potrebbero dire altro.',
        'Questo strumento non garantisce la conformità all’AI Act dell’UE: la responsabilità resta di chi pubblica l’immagine.',
      ],
    },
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
