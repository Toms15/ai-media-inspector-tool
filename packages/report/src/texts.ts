import type {
  AiSourceType,
  C2paProvenance,
  Confidence,
  Container,
  DetectedStatus,
  ErrorReason,
  RefusalReason,
  Scope,
  SignalKind,
  SignatureState,
} from '@imprinta/core';
import type { DownloadFailure } from './download-failure.ts';
import type { GroupId, SectionId } from './image-groups.ts';
import type { Declaration, ProvenanceCombination } from './provenance.ts';
import type { Reading } from './reading.ts';
import type { InformationReason } from './signal-groups.ts';
import type { SignatureCheck } from './signature-check.ts';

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
  /** The images read from an address, which only the command does. */
  readonly addresses: {
    /** The label of the address, in the details. */
    readonly label: string;
    readonly notDownloaded: string;
    readonly notDownloadedCount: string;
    readonly reasons: Readonly<Record<DownloadFailure, string>>;
    /** After a reason, the code the site answered with. */
    readonly httpStatus: (code: number) => string;
    /** Said once in a Report, of one Served copy or many. */
    readonly servedCopy: string;
    /** After it, when one of them has no marker. It must not sound like "not AI". */
    readonly servedCopyNoMarker: string;
    /** In place of `details.explanations.remote`, which says that the tool makes no request. */
    readonly remote: string;
  };
  /** The web pages named by their address, which only the command reads. */
  readonly pages: {
    readonly label: string;
    readonly notRead: string;
    readonly notReadCount: string;
    /** In place of those of `addresses`, which name the image. */
    readonly reasons: Readonly<Partial<Record<DownloadFailure, string>>>;
    /** Before a number, as the three that come after `hasMore`. */
    readonly images: string;
    readonly noImages: string;
    readonly hasMore: string;
    readonly repeated: string;
    readonly embedded: string;
    readonly unusable: string;
    /** Said once in every Report with a page: nobody can tell that all its images were found. */
    readonly mayBeMissing: string;
    /** Shown while the images are downloaded. It must fit a narrow terminal. */
    readonly progress: (image: number, images: number) => string;
  };
  readonly signalKinds: Readonly<Record<SignalKind, string>>;
  readonly containers: Readonly<Record<Container, string>>;
  readonly scopes: Readonly<Record<Scope, string>>;
  readonly confidences: Readonly<Record<Confidence, string>>;
  readonly signatures: Readonly<Record<SignatureState, string>>;
  /**
   * What came of checking the signatures with c2patool, which only the command
   * does. A sound one never says that the content is true, nor who signed.
   */
  readonly signatureCheck: {
    /** Under the name of an image in the list. */
    readonly notes: Readonly<Record<Exclude<SignatureCheck, 'sound'>, string>>;
    /** Under the state of the signature, in the details of one image. */
    readonly explanations: Readonly<Record<SignatureCheck, string>>;
    /** In the same place when nobody asked to check it. The page, which cannot, says `details.explanations.notVerified`. */
    readonly notAsked: string;
    /** An ingredient failure, in the list and in the details. */
    readonly ingredient: string;
    /** In place of the meaning of `review`, when only the signature asks for it. */
    readonly reviewMeaning: string;
    /** `version` is that of c2patool. */
    readonly checkedBy: (version: string) => string;
    /** Before the counts of the outcomes. */
    readonly countsTitle: (version: string) => string;
    readonly failedCount: string;
    /** The same count, in a warning on its own. */
    readonly failedWarning: string;
    readonly ingredientCount: string;
    readonly meaning: string;
    readonly none: string;
  };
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
      /** Of the page. The command, which can check the signature, says `signatureCheck.notAsked`. */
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
    readonly badAddress: (address: string) => string;
    readonly credentials: (address: string) => string;
    /** For Marker writing. */
    readonly noAddresses: (address: string) => string;
    readonly missingValue: (option: string) => string;
    readonly noFolders: (path: string) => string;
    readonly originNeeded: string;
    readonly badAiSystem: string;
    /** Why the signatures cannot be checked. */
    readonly c2patool: {
      readonly withoutVerify: string;
      readonly notInstalled: string;
      readonly not_a_program: (path: string) => string;
      readonly not_c2patool: (path: string) => string;
      readonly ignores_settings: (path: string) => string;
      readonly unfinished_trial: (path: string) => string;
      readonly no_temporary_folder: (folder: string) => string;
      readonly full_temporary_folder: (folder: string) => string;
      /** Said after the others, but for the last two. */
      readonly install: string;
    };
  };
  /** The outcomes of Marker writing. */
  readonly marking: {
    readonly outcomes: Readonly<Record<'marked' | 'unchanged' | 'refused', string>>;
    /** The path comes last, so that the page can show it in a frame of its own. */
    readonly copy: (path: string) => string;
    readonly inPlace: string;
    readonly nothingToWrite: string;
    /** Why a file was refused. `existing` is the value in the file that differs, or the path of the file in the way: it comes last, as in `copy`. */
    readonly refusals: Readonly<Record<RefusalReason | 'copy_exists' | 'not_saved', (existing: string) => string>>;
    readonly interrupted: string;
  };
  /** What only the web page says. Its numbers come already formatted. */
  readonly page: {
    /** What a search engine or a shared link shows of the page. Nothing here may promise more than the tool does: it reads what a file declares. */
    readonly about: {
      /** Before the name of the tool, in the title of the page. */
      readonly title: string;
      readonly description: string;
    };
    /** The name of the language that is not shown, in that language. */
    readonly otherLanguage: string;
    readonly theme: {
      readonly title: string;
      /** Names the button that opens the choice, with the present one. */
      readonly present: (theme: string) => string;
      readonly names: Readonly<Record<'system' | 'light' | 'dark', string>>;
      /** What the page stores, and nothing else: the theme and the language. */
      readonly stored: string;
    };
    /** The menu of the page, whose sections are not those of the Report. */
    readonly menu: {
      readonly name: string;
      readonly sections: Readonly<Record<'scan' | 'declare' | 'how', string>>;
      /** Beside the name of the Scan, for a screen reader, while one runs and another section is open. */
      readonly scanning: string;
    };
    /** The badge next to the title, for a screen reader. */
    readonly version: (version: string) => string;
    readonly intro: string;
    /** What the page shows before the first Scan, with `privacy` after it. */
    readonly opening: {
      readonly lead: string;
      /** Before the command that scans a web page. */
      readonly site: string;
      /** In place of what needs JavaScript, where there is none. "How it works" is then below. */
      readonly noScript: string;
    };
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
    /** For a fault of the tool: a file that cannot be read does not stop a Scan. */
    readonly failed: (images: string) => string;
    /** With the message of a Scan that ended while another section was open. */
    readonly seeReport: string;
    readonly closeNotice: string;
    readonly report: string;
    /** Before the counts of a running Scan. */
    readonly soFar: string;
    /** Names the buttons that lead to the sections. */
    readonly goTo: string;
    /** The sections of the Report. `none` is said when no image of the Scan is there: it must not sound like an all-clear. */
    readonly sections: Readonly<Record<SectionId, { readonly title: string; readonly lead: string; readonly none: string }>>;
    /** Said once, before the groups that have the names of AI tools. */
    readonly toolGroups: string;
    /** The titles of the groups. Those of one status have its name. */
    readonly groupTitles: Readonly<Record<Exclude<GroupId, DetectedStatus>, string>>;
    /** What a group means, and what to do. */
    readonly groupAdvice: Readonly<Record<GroupId, string>>;
    /** In the group `no_marker`: why its count is not that of the status. */
    readonly noMarkerElsewhere: (images: string) => string;
    /** In the group `online`: why its count is not that of `onlineOnly`. */
    readonly onlineElsewhere: (images: string) => string;
    /** Why one image has its status, or what was not read of it, in a few words. */
    readonly reasons: {
      readonly c2pa: string;
      readonly ingredient: string;
      readonly iptc: string;
      readonly unclearSource: string;
      readonly aigc: string;
      readonly unclearAigc: string;
      readonly parameters: string;
      readonly iptcAiField: string;
      readonly generator: string;
      readonly mention: string;
      readonly unreadableC2pa: string;
      readonly skipped: string;
      readonly unsupported: string;
    };
    /** The figures of the whole Report, whatever the filters. */
    readonly allImagesData: (images: string) => string;
    readonly yes: string;
    readonly no: string;
    readonly provenanceNote: string;
    readonly toolsNote: string;
    readonly search: string;
    readonly openAll: string;
    readonly closeAll: string;
    /** With filters on: how many images they let through, or the place of one in its group. */
    readonly partOf: (part: string, total: string) => string;
    /** The same, after a larger `part`. */
    readonly ofTotal: (total: string) => string;
    readonly shownImages: (shown: string, total: string) => string;
    readonly noneWithFilters: string;
    readonly removeFilter: (name: string) => string;
    readonly clearFilters: string;
    readonly showMore: (images: string) => string;
    /** Over the sections, whose rows have the thumbnails. */
    readonly thumbnailsNote: string;
    readonly previousImage: string;
    readonly nextImage: string;
    /** The filter for the images that `provenanceCounts.online` counts. */
    readonly onlineOnly: string;
    readonly downloadCsv: string;
    readonly csvHolds: string;
    /** The name of the downloaded file. It never has text of an image in it. */
    readonly csvFile: string;
    /** The same, of a partial Report: nothing in the CSV itself says so. */
    readonly partialCsvFile: string;
    readonly imageDetails: string;
    /** Marker writing, in the details of one image. Its section has the same fields. It never says that the source file changes. */
    readonly declare: {
      readonly title: string;
      /** Heads the reason, when it takes the place of the form. */
      readonly cannot: string;
      readonly lead: string;
      readonly origin: string;
      readonly originNeeded: string;
      readonly aiSystem: string;
      readonly badAiSystem: string;
      readonly submit: string;
      readonly working: string;
      /** After the name of the copy. The page cannot know whether the browser saved it. */
      readonly downloading: string;
    };
    /** The section for Marker writing on one image, with no Report. It never says that what is declared was checked. */
    readonly declareSection: {
      readonly lead: string;
      readonly steps: Readonly<Record<'image' | 'declaration' | 'copy', string>>;
      readonly choose: string;
      readonly dropHint: string;
      /** More than one file, or a folder, was dropped. */
      readonly oneOnly: string;
      readonly reading: string;
      readonly another: string;
      /** In place of the form, for an image already detected as generated or edited. */
      readonly already: string;
      readonly alreadyNothing: string;
      readonly next: string;
      readonly noAiSystem: string;
      readonly change: string;
      readonly notChecked: string;
      /** As `declare.downloading`, where there is no Report. */
      readonly downloading: string;
    };
    readonly close: string;
    readonly thirdPartyLicences: string;
    /** After the name of a link, for a screen reader. */
    readonly newTab: string;
    /** The commands to copy. Only the names of files and addresses change with the language. */
    readonly commands: Readonly<Record<'scanFolder' | 'scanPage' | 'install' | 'scanInstalled', string>>;
    /** Over the commands. */
    readonly terminal: string;
    readonly copy: string;
    readonly copied: string;
    readonly notCopied: string;
    readonly howItWorks: {
      readonly readTitle: string;
      readonly read: readonly [metadata: string, places: string, names: string, formats: string];
      readonly limitsTitle: string;
      /** The page says `noMarkerWarning` and `details.explanations.notVerified` with them. */
      readonly limits: readonly [status: string, pixels: string, lost: string, online: string, compliance: string];
      readonly declareTitle: string;
      readonly declare: readonly string[];
      readonly terminalTitle: string;
      /** Each before the commands it speaks of, but for `servedCopy`. */
      readonly terminal: Readonly<Record<'why' | 'withoutInstalling' | 'installed' | 'servedCopy', string>>;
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
  addresses: {
    label: 'Address',
    notDownloaded: 'Image not downloaded',
    notDownloadedCount: 'Images that could not be downloaded, which are not counted',
    reasons: {
      not_found: 'There is nothing at this address.',
      refused: 'The site refused the request.',
      other_answer: 'The site did not send the image.',
      web_page: 'The site sent a web page in place of the image.',
      not_an_image: 'What the site sent is not an image.',
      no_answer: 'The site did not answer within 30 seconds.',
      too_slow: 'The download was not over after 2 minutes.',
      too_large: 'The image is larger than 50 MB.',
      too_many_redirects: 'The site leads to other addresses more than 5 times in a row.',
      bad_redirect: 'The site leads to an address that this tool does not open.',
      private_address:
        'The address leads inside a private network, or to this computer. This tool goes there only if you write an IP address or a local name, such as localhost.',
      certificate_expired: 'The security certificate of the site has expired, or is not valid yet.',
      certificate_other_site: 'The security certificate belongs to another site.',
      certificate: 'The security certificate of the site is not one this computer trusts.',
      host_not_found: 'The site was not found: check its name and your connection.',
      connection: 'The connection to the site failed or broke off.',
      bad_answer: 'The answer of the site could not be read.',
      site_given_up: 'Not requested: the site had not answered for three images of this page in a row.',
      page_too_slow: 'Not requested: the images of this page had already taken 30 minutes.',
    },
    httpStatus: (code) => `(Code ${code})`,
    servedCopy:
      'What was read from an address is the copy that the site sends to its visitors. It may have lost the metadata of the original, which is the file to check.',
    servedCopyNoMarker:
      'So “No marker found” says even less in such a copy: the original may have a marker that the site removed.',
    remote:
      'The file says that it has Content Credentials kept online. This tool did not read them, because it never opens an address written in a file. They may say more, for example whether AI was used: check them with a tool that reads Content Credentials online.',
  },
  pages: {
    label: 'Web page',
    notRead: 'Page not read',
    notReadCount: 'Web pages that could not be read, whose images are not counted',
    reasons: {
      other_answer: 'The site did not send the page.',
      too_large: 'The page is larger than 10 MB.',
    },
    images: 'Images found',
    noImages: 'No images to download were found in this page. JavaScript may add them, and this tool does not run it.',
    hasMore: 'The page has more than this tool reads at most, 1,000 images or 50,000 addresses: the rest was left out.',
    repeated: 'Already in this Report, and not repeated',
    embedded: 'Images or placeholders written inside the page itself, not scanned',
    unusable: 'Images whose address this tool does not open, not scanned',
    mayBeMissing:
      'Some images of a web page may be missing: this tool reads the page as the site sends it, without running JavaScript, and leaves out backgrounds, icons and previews for social networks.',
    progress: (image, images) => `Image ${image} of ${images} in the page…`,
  },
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
  signatureCheck: {
    notes: {
      changed: 'Invalid signature: the file changed after it was signed.',
      expired:
        'Invalid signature: the file does not appear changed, but the certificate has expired and the date of the signature is not confirmed.',
      other: 'Invalid signature: there is another problem with it.',
      failed: 'The signature could not be checked.',
    },
    explanations: {
      sound:
        'The file does not appear changed since it was signed. Who signed it is not confirmed, and a valid signature does not mean that the content is true.',
      changed: 'The file changed after it was signed. What its Content Credentials say does not count towards the status.',
      expired:
        'The file does not appear changed, but the certificate has expired and the date of the signature is not confirmed. What its Content Credentials say does not count towards the status.',
      other: 'There is another problem with the signature. What the Content Credentials say does not count towards the status.',
      failed: 'The signature could not be checked: what the Content Credentials say could have been altered.',
    },
    notAsked: 'The signature was not checked: what the Content Credentials say could have been altered. To check it, add --verify-signatures.',
    ingredient:
      'The Content Credentials of an ingredient failed the signature check. AI signals from ingredients give “Needs review” at most.',
    reviewMeaning:
      'The signature of the Content Credentials is invalid, and nothing else in the file clearly points to AI. An invalid signature is not a sign of AI: a person should check.',
    checkedBy: (version) => `Signature checked by c2patool ${version}, configured not to use the network.`,
    countsTitle: (version) => `Signatures, checked by c2patool ${version}, configured not to use the network`,
    failedCount: 'Could not be checked',
    failedWarning: 'Signatures that could not be checked',
    ingredientCount: 'Valid, but with an ingredient that failed the check',
    meaning:
      'A valid signature means that the file does not appear changed since it was signed, not that its content is true. Who signed is not confirmed.',
    none: 'No image has Content Credentials inside the file, so there was no signature to check.',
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
    usage: `\
Usage: imprinta scan [--all] [--json | --csv] [--verify-signatures]
                     [--c2patool <path>] <file, folder or address>...
       imprinta mark --origin generated|edited [--ai-system <name>] [--in-place] <file>...`,
    help: `\
scan finds the AI-generation markers that image files declare in their metadata.
mark writes in JPEG, PNG and WebP files that they were generated or edited with
AI. It records what you declare, and does not check it.

Options of scan:
  --all      List every image, and not only those that need a look or have
             Content Credentials only online
  --json     Print every image as JSON, for scripts: the same in every language
  --csv      Print every image as CSV, for a spreadsheet
  --verify-signatures
             Check the signatures of Content Credentials (C2PA) with c2patool, a
             separate program: https://github.com/contentauth/c2patool
  --c2patool <path>
             Where c2patool is, if it is not among the installed programs

Options of mark:
  --origin generated|edited  What to declare: made with AI, or edited with AI
  --ai-system <name>         Also write the name of the AI system used
  --in-place                 Change the files themselves, without a backup. By
                             default each gets a marked copy: photo-ai.jpg

Other options:
  --help     Show this help
  --version  Show the version

To see why one image has its status, name its file or address alone:
  imprinta scan photo.jpg

An address starts with http:// or https://, and is that of an image or of a web
page, whose images are scanned. Links are not followed:
  imprinta scan https://example.com/photo.jpg
  imprinta scan https://example.com/article
The command uses the network only for the addresses you write, the images of
those pages and the addresses these redirect to. Some images may be missing,
since JavaScript is not run. A site can send a copy without the metadata of the
original, which is the file to check.

--verify-signatures starts c2patool, configured not to use the network, on each
image with Content Credentials inside the file. A valid signature means that the
file does not appear changed since it was signed, not that its content is true.

With --json and --csv, warnings go to standard error. To save the Report:
  imprinta scan --csv photos > report.csv`,
    jsonOrCsv: 'Use either --json or --csv, not both.',
    unknownOption: (option) => `Unknown option: ${option}`,
    notFound: (path) => `Not found: ${path}`,
    notFileOrFolder: (path) => `Not a file or a folder: ${path}`,
    badAddress: (address) => `Not a valid address: ${address}`,
    credentials: (address) => `This address has a user name or a password, which this tool never sends: ${address}`,
    noAddresses: (address) => `This is an address: ${address}. Download the image first, then name the file.`,
    missingValue: (option) => `${option} needs a value.`,
    noFolders: (path) => `This is a folder: ${path}. Name the images one by one: each marking is a declaration about that image.`,
    originNeeded: 'Say what to declare: --origin generated or --origin edited.',
    badAiSystem: 'The name of the AI system must be plain text, not empty and at most 200 bytes long.',
    c2patool: {
      withoutVerify: '--c2patool only says where the program is: add --verify-signatures to check the signatures.',
      notInstalled: 'c2patool, the program that checks the signatures, was not found among the installed programs.',
      not_a_program: (path) => `Not a program that can be started: ${path}`,
      not_c2patool: (path) => `This program does not start, or is not c2patool: ${path}`,
      ignores_settings: (path) =>
        `This c2patool does not read the settings that keep it off the network, as can happen with an old version, in a container or in a sandbox: ${path}`,
      unfinished_trial: (path) =>
        `This c2patool did not finish the trial that comes before the scan, as can happen when it crashes or takes more than 10 seconds: ${path}`,
      no_temporary_folder: (folder) => `The temporary folder that c2patool needs could not be created in: ${folder}`,
      full_temporary_folder: (folder) => `The files that c2patool needs could not be written in the temporary folder, which may be full: ${folder}`,
      install:
        'To install c2patool: https://github.com/contentauth/c2patool#installation. If it is already somewhere else, add --c2patool <path>.',
    },
  },
  marking: {
    outcomes: { marked: 'Marked', unchanged: 'Already marked', refused: 'Not marked' },
    copy: (path) => `Marked copy: ${path}`,
    inPlace: 'The file itself was changed.',
    nothingToWrite: 'The file already carries what you declare: nothing was written.',
    refusals: {
      unsupported_format: () => 'Writing is possible only on JPEG, PNG and WebP images.',
      already_marked: () => 'This image is already detected as generated or edited with AI.',
      already_marked_without_name: () =>
        'This image is already detected as generated or edited with AI. Nothing was added, not even the name of an AI system.',
      c2pa: () =>
        'This image has C2PA provenance (an embedded manifest or a remote manifest reference). Writing would invalidate its signature, so it is never written.',
      different_source_type: (existing) =>
        `The file already carries another Digital Source Type, which is never replaced: ${existing}`,
      different_ai_system: (existing) => `The file already names another AI system, which is never replaced: ${existing}`,
      extended_xmp: () => 'This image has Extended XMP, which this tool does not write to.',
      multiple_packets: () => 'This image has more than one XMP packet, so it is unclear which one to change.',
      unfillable: () =>
        'This image already has one of the fields to write, but blank, and either more than once or in a form that cannot be filled in safely.',
      other_encoding: () =>
        'The XMP metadata of this image declares a text encoding other than UTF-8, the one this tool writes in.',
      picture_index: () =>
        'This JPEG holds other pictures, such as a preview, with their index before the XMP metadata. Writing would make the index wrong, and other programs could no longer find them.',
      malformed: () =>
        'This image has a damaged structure or unreadable XMP metadata, so it cannot be written safely.',
      too_large: () => 'This image or its XMP metadata is too large to be written safely.',
      unreadable: () => 'The file could not be read, or it changed in the meantime.',
      not_confirmed: () => 'On the check reading, the image does not declare what you asked for, so nothing was saved.',
      copy_exists: (path) => `There is already a file with the name of the copy, and it is never overwritten: ${path}`,
      not_saved: () => 'The result could not be saved. Check the permissions of the file and its folder, and the free space.',
    },
    interrupted: 'Interrupted. The files not listed above were not marked.',
  },
  page: {
    about: {
      title: 'Check whether an image declares AI',
      description:
        'Read the metadata of your images in your browser and find the C2PA, IPTC and XMP markers that declare AI. No file is sent. You can also declare it yourself.',
    },
    otherLanguage: 'Italiano',
    theme: {
      title: 'Theme',
      present: (theme) => `Theme: ${theme}`,
      names: { system: 'System', light: 'Light', dark: 'Dark' },
      stored:
        'When you close it, this page remembers only the theme, if you chose Light or Dark, and the language, if you changed it. They stay in this browser and say nothing about your files.',
    },
    menu: {
      name: 'Sections',
      sections: { scan: 'Scan', declare: 'Declare AI', how: 'How it works' },
      scanning: 'scan running',
    },
    version: (version) => `Version ${version}`,
    intro: 'Find the AI-generation markers that image files declare in their metadata.',
    opening: {
      lead: 'Find which images declare the use of AI, or declare it yourself.',
      site: 'To check the images of a web page, run this in a terminal, with its address in place of the example:',
      noScript: 'To read your files, this page needs JavaScript, which is turned off in this browser. The imprinta command works without this page.',
    },
    chooseFolder: 'Choose a folder',
    chooseFiles: 'Choose files',
    dropHint: 'Or drop files and folders anywhere on this page.',
    uploadPrompt: 'Your browser may call this an “upload”. Nothing is sent: it only lets this page read the files.',
    privacy: 'Your files never leave this device. They are read in your browser, and once loaded this page makes no network requests.',
    resultLost: 'Nothing about your files is saved. If you close or reload this tab, you lose the result.',
    listing: 'Listing the files…',
    filesRead: (read, total) => `Files read: ${read} of ${total}`,
    percentRead: (percent) => `${percent}% of the files read.`,
    cancel: 'Cancel scan',
    cancelling: 'Cancelling after the current file…',
    complete: (images) => `Scan complete. Images: ${images}.`,
    cancelled: (images) => `Scan cancelled. Images: ${images}.`,
    failed: (images) => `Scan stopped by an unexpected error. Images: ${images}.`,
    seeReport: 'See the Report',
    closeNotice: 'Close the notice',
    report: 'Report',
    soFar: 'So far',
    goTo: 'Go to',
    sections: {
      look: {
        title: 'To look at',
        lead: 'Here the metadata is not enough: a person has to check.',
        none: 'Nothing that was read asks for a check. Metadata is easily lost, so this does not mean that no image is AI.',
      },
      declared: {
        title: 'AI already declared',
        lead: 'The file itself says so. Before you publish these images, decide whether and how to tell whoever sees them.',
        none: 'No image declares AI in what was read. This does not mean that none is AI.',
      },
      rest: {
        title: 'The rest',
        lead: 'No AI marker was found in the metadata that was read, or the format is not supported.',
        none: 'There are no other images.',
      },
    },
    toolGroups: 'Some groups have the name of an AI tool, because the metadata names it. A name does not prove that the tool was used.',
    groupTitles: {
      online: 'Content Credentials only online',
      partly_read: 'Metadata read only in part',
      c2pa: 'Content Credentials, no AI tool named',
      iptc: 'IPTC, no AI tool named',
      parameters: 'Settings of an AI generator, no AI tool named',
      aigc: 'AIGC label, no AI tool named',
    },
    groupAdvice: {
      review: 'Something suggests AI, but does not say it clearly. Look at the image, and ask whoever made it.',
      online: 'The file only points to information kept online, which was not read and may say more. Check the file with a tool that reads Content Credentials online.',
      partly_read: 'Part of the metadata could not be read and may say more. Look for the original file, or ask whoever sent it.',
      error: 'The file could not be read in full, and may hold a marker that is not shown here. Open it, or get a new copy of the original.',
      c2pa: 'The Content Credentials declare AI. Their signature was not checked.',
      iptc: 'The IPTC field declares AI, without naming a tool. If you need to know which, ask whoever made them.',
      parameters: 'The settings of the generator are in the file, and may hold the prompt: keep it in mind before you publish them.',
      aigc: 'They carry the label that Chinese providers write on AI content.',
      no_marker: 'This does not mean that they are not AI: metadata is easily lost. If in doubt, ask where they come from.',
      unsupported: 'This tool did not look for markers in them. If there is one, check the original in JPEG, PNG, WebP, AVIF or HEIC.',
    },
    noMarkerElsewhere: (images) => `More images with this status are under “To look at”, because part of what they carry was not read: ${images}.`,
    onlineElsewhere: (images) => `More images with Content Credentials only online are in other groups, by their status: ${images}.`,
    reasons: {
      c2pa: 'The Content Credentials say so (signature not checked)',
      ingredient: 'The Content Credentials declare AI for an image used to make this one',
      iptc: 'The IPTC field says so',
      unclearSource: 'The field on how it was made does not clearly say AI',
      aigc: 'The AIGC label says so',
      unclearAigc: 'It has an AIGC label that is not clear',
      parameters: 'It holds the settings of an AI generator',
      iptcAiField: 'An IPTC field about AI is filled in',
      generator: 'The software named has the name of an AI tool',
      mention: 'A text in it mentions AI',
      unreadableC2pa: 'It has Content Credentials that could not be read in full',
      skipped: 'Part of its metadata could not be read',
      unsupported: 'Not analysed',
    },
    allImagesData: (images) => `Figures for all the images (${images})`,
    yes: 'yes',
    no: 'no',
    provenanceNote:
      'That metadata is there does not mean that it declares AI, and “Neither IPTC nor C2PA” does not mean that an image is not AI. “Not known”: nothing was found, but the image is not supported or was not read in full. Those with C2PA online only are also counted under “C2PA: yes”.',
    toolsNote:
      'A name does not prove that the tool was used. An image counts once for each tool it mentions, whatever its status, so these numbers can differ from those of the groups.',
    search: 'Search by name or folder',
    openAll: 'Open all',
    closeAll: 'Close all',
    partOf: (part, total) => `${part} of ${total}`,
    ofTotal: (total) => `of ${total}`,
    shownImages: (shown, total) => `Images: ${shown} of ${total}`,
    noneWithFilters: 'No images match these filters.',
    removeFilter: (name) => `Remove the filter: ${name}`,
    clearFilters: 'Clear filters',
    showMore: (images) => `Show more (${images})`,
    thumbnailsNote: 'Thumbnails only help you recognise the images. The status comes from the metadata: this tool does not look at what they show.',
    previousImage: 'Previous image',
    nextImage: 'Next image',
    onlineOnly: 'C2PA online only',
    downloadCsv: 'Download CSV',
    csvHolds: 'The CSV has every image of this Report, whatever the filters: open it in a spreadsheet to sort them.',
    csvFile: 'imprinta-report.csv',
    partialCsvFile: 'imprinta-report-partial.csv',
    imageDetails: 'Image details',
    declare: {
      title: 'Declare the use of AI',
      cannot: 'This image cannot be marked',
      lead: 'If you know that this image was generated or edited with AI, you can write it in the metadata of a copy. It records what you declare: this tool does not check it. The file you chose stays as it is.',
      origin: 'What do you declare?',
      originNeeded: 'Choose what you declare.',
      aiSystem: 'AI system used (optional)',
      badAiSystem: 'The name of the AI system must be plain text, at most 200 bytes long. To leave it out, leave the field empty.',
      submit: 'Download the marked copy',
      working: 'Preparing the copy…',
      downloading: 'It is ready: look for it in your browser’s downloads. It does not appear in this Report.',
    },
    declareSection: {
      lead: 'If you know that an image was generated or edited with AI, you can write it in the metadata of a copy.',
      steps: { image: 'The image', declaration: 'The declaration', copy: 'The copy' },
      choose: 'Choose an image',
      dropHint: 'Or drop it anywhere on this page. Just one, in JPEG, PNG or WebP.',
      oneOnly: 'One image at a time: each declaration is about one precise image. Nothing has changed.',
      reading: 'Reading the image…',
      another: 'Another image',
      already: 'This image already declares AI',
      alreadyNothing: 'There is nothing to add: what the file declares is never replaced.',
      next: 'Next',
      noAiSystem: 'No AI system named',
      change: 'Change',
      notChecked: 'The copy records what you declare: this tool does not check it. The file you chose stays as it is.',
      downloading: 'It is ready: look for it in your browser’s downloads. The original stays as it is.',
    },
    close: 'Close',
    thirdPartyLicences: 'Third-party licences (opens in a new tab)',
    newTab: 'opens in a new tab',
    commands: {
      scanFolder: 'npx imprinta@latest scan photos',
      scanPage: 'npx imprinta@latest scan https://example.com/article',
      install: 'npm install --global imprinta',
      scanInstalled: 'imprinta scan photos',
    },
    terminal: 'Terminal',
    copy: 'Copy',
    copied: 'Command copied.',
    notCopied: 'The browser did not let this page copy. Select the command and copy it by hand.',
    howItWorks: {
      readTitle: 'Which metadata is read',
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
      declareTitle: 'Declaring AI',
      declare: [
        'In “Declare AI”, or in the details of an image of the Report, you can make a copy that declares that it was generated or edited with AI. IPTC’s Digital Source Type is written in its XMP metadata and, if you give it, the name of the AI system used.',
        'It is your declaration: this tool records it and does not check it. The original stays as it is, and what a file already declares is never replaced.',
      ],
      terminalTitle: 'Checking images from the terminal',
      terminal: {
        why: 'This page reads only the files you choose. To check images that are already online, use the imprinta command, which needs Node.js 24 or later.',
        withoutInstalling: 'Without installing it, for a folder or for a web page:',
        installed: 'If you use it often, install it. You then update it yourself, with the same command that installs it:',
        servedCopy: 'The copy that a site sends may have lost the metadata: the original is the file to check.',
      },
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
  addresses: {
    label: 'Indirizzo',
    notDownloaded: 'Immagine non scaricata',
    notDownloadedCount: 'Immagini che non è stato possibile scaricare, non contate',
    reasons: {
      not_found: 'A questo indirizzo non c’è nulla.',
      refused: 'Il sito ha rifiutato la richiesta.',
      other_answer: 'Il sito non ha inviato l’immagine.',
      web_page: 'Il sito ha inviato una pagina web al posto dell’immagine.',
      not_an_image: 'Ciò che il sito ha inviato non è un’immagine.',
      no_answer: 'Il sito non ha risposto entro 30 secondi.',
      too_slow: 'Dopo 2 minuti lo scaricamento non era finito.',
      too_large: 'L’immagine supera i 50 MB.',
      too_many_redirects: 'Il sito rimanda ad altri indirizzi più di 5 volte di seguito.',
      bad_redirect: 'Il sito rimanda a un indirizzo che questo strumento non apre.',
      private_address:
        'L’indirizzo porta dentro una rete privata, o a questo computer. Questo strumento ci va solo se scrivi un indirizzo IP o un nome locale, come localhost.',
      certificate_expired: 'Il certificato di sicurezza del sito è scaduto, o non è ancora valido.',
      certificate_other_site: 'Il certificato di sicurezza è di un altro sito.',
      certificate: 'Il certificato di sicurezza del sito non è tra quelli di cui questo computer si fida.',
      host_not_found: 'Il sito non è stato trovato: controlla il nome e la tua connessione.',
      connection: 'La connessione al sito non è riuscita o si è interrotta.',
      bad_answer: 'Non è stato possibile leggere la risposta del sito.',
      site_given_up: 'Non richiesta: il sito non aveva risposto per tre immagini di seguito di questa pagina.',
      page_too_slow: 'Non richiesta: le immagini di questa pagina avevano già richiesto 30 minuti.',
    },
    httpStatus: (code) => `(Codice ${code})`,
    servedCopy:
      'Ciò che è stato letto da un indirizzo è la copia che il sito invia a chi lo visita. Può aver perso i metadati dell’originale, che è il file da controllare.',
    servedCopyNoMarker:
      'Quindi “Nessun marcatore trovato” dice ancora meno in una copia così: l’originale può avere un marcatore che il sito ha tolto.',
    remote:
      'Il file dice di avere Content Credentials conservate online. Questo strumento non le ha lette, perché non apre mai un indirizzo scritto in un file. Potrebbero dire altro, per esempio se è stata usata l’IA: controllale con uno strumento che legge le Content Credentials online.',
  },
  pages: {
    label: 'Pagina web',
    notRead: 'Pagina non letta',
    notReadCount: 'Pagine web che non è stato possibile leggere, con immagini non contate',
    reasons: {
      other_answer: 'Il sito non ha inviato la pagina.',
      too_large: 'La pagina supera i 10 MB.',
    },
    images: 'Immagini trovate',
    noImages: 'In questa pagina non è stata trovata nessuna immagine da scaricare. Può aggiungerle JavaScript, che questo strumento non esegue.',
    hasMore: 'La pagina ha più di quanto questo strumento legge al massimo, 1.000 immagini o 50.000 indirizzi: il resto è stato tralasciato.',
    repeated: 'Già in questo Report, e non ripetute',
    embedded: 'Immagini o segnaposto scritti dentro la pagina stessa, non scansionati',
    unusable: 'Immagini il cui indirizzo questo strumento non apre, non scansionate',
    mayBeMissing:
      'Alcune immagini di una pagina web possono mancare: questo strumento legge la pagina come il sito la invia, senza eseguire JavaScript, e tralascia sfondi, icone e anteprime per i social network.',
    progress: (image, images) => `Immagine ${image} di ${images} nella pagina…`,
  },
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
  signatureCheck: {
    notes: {
      changed: 'Firma non valida: il file è cambiato dopo la firma.',
      expired:
        'Firma non valida: il file non risulta cambiato, ma il certificato è scaduto e la data della firma non è confermata.',
      other: 'Firma non valida: c’è un altro problema con la firma.',
      failed: 'Non è stato possibile controllare la firma.',
    },
    explanations: {
      sound:
        'Il file non risulta cambiato da quando è stato firmato. Chi lo ha firmato non è confermato, e una firma valida non significa che il contenuto sia vero.',
      changed: 'Il file è cambiato dopo la firma. Ciò che dicono le sue Content Credentials non conta per lo stato.',
      expired:
        'Il file non risulta cambiato, ma il certificato è scaduto e la data della firma non è confermata. Ciò che dicono le sue Content Credentials non conta per lo stato.',
      other: 'C’è un altro problema con la firma. Ciò che dicono le Content Credentials non conta per lo stato.',
      failed: 'Non è stato possibile controllare la firma: ciò che dicono le Content Credentials potrebbe essere stato alterato.',
    },
    notAsked:
      'La firma non è stata controllata: ciò che dicono le Content Credentials potrebbe essere stato alterato. Per controllarla, aggiungi --verify-signatures.',
    ingredient:
      'Le Content Credentials di un ingrediente non hanno superato il controllo della firma. I segnali IA degli ingredienti danno al massimo “Da verificare”.',
    reviewMeaning:
      'La firma delle Content Credentials non è valida e nient’altro nel file indica chiaramente l’IA. Una firma non valida non è un segno di IA: serve il controllo di una persona.',
    checkedBy: (version) => `Firma controllata da c2patool ${version}, configurato per non usare la rete.`,
    countsTitle: (version) => `Firme, controllate da c2patool ${version}, configurato per non usare la rete`,
    failedCount: 'Non è stato possibile controllarla',
    failedWarning: 'Firme che non è stato possibile controllare',
    ingredientCount: 'Valide, ma con un ingrediente che non ha superato il controllo',
    meaning:
      'Una firma valida significa che il file non risulta cambiato da quando è stato firmato, non che il suo contenuto sia vero. Chi ha firmato non è confermato.',
    none: 'Nessuna immagine ha Content Credentials dentro il file, quindi non c’erano firme da controllare.',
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
    usage: `\
Uso: imprinta scan [--all] [--json | --csv] [--verify-signatures]
                   [--c2patool <percorso>] <file, cartella o indirizzo>...
     imprinta mark --origin generated|edited [--ai-system <nome>] [--in-place] <file>...`,
    help: `\
scan trova i marcatori di generazione con IA che i file immagine dichiarano nei
metadati. mark scrive in file JPEG, PNG e WebP che sono stati generati o
modificati con IA. Registra ciò che dichiari tu, e non lo controlla.

Opzioni di scan:
  --all      Elenca tutte le immagini, non solo quelle da guardare o con
             Content Credentials solo online
  --json     Scrive tutte le immagini in JSON, per gli script: uguale in ogni lingua
  --csv      Scrive tutte le immagini in CSV, per un foglio di calcolo
  --verify-signatures
             Controlla le firme delle Content Credentials (C2PA) con c2patool, un
             programma a parte: https://github.com/contentauth/c2patool
  --c2patool <percorso>
             Dove si trova c2patool, se non è tra i programmi installati

Opzioni di mark:
  --origin generated|edited  Che cosa dichiarare: generata con IA (generated) o
                             modificata con IA (edited)
  --ai-system <nome>         Scrive anche il nome del sistema IA usato
  --in-place                 Modifica i file stessi, senza una copia di riserva.
                             Altrimenti crea copie marcate: foto-ai.jpg

Altre opzioni:
  --help     Mostra questo aiuto
  --version  Mostra la versione

Per vedere perché un’immagine ha il suo stato, indica solo il suo file o
indirizzo:
  imprinta scan foto.jpg

Un indirizzo inizia con http:// o https://, ed è quello di un’immagine o di una
pagina web, di cui si scansionano le immagini. I link non vengono seguiti:
  imprinta scan https://example.com/foto.jpg
  imprinta scan https://example.com/articolo
Il comando usa la rete solo per gli indirizzi che scrivi, per le immagini di
quelle pagine e per gli indirizzi a cui questi rimandano. Alcune immagini
possono mancare, perché JavaScript non viene eseguito. Un sito può inviare una
copia senza i metadati dell’originale, che è il file da controllare.

--verify-signatures avvia c2patool, configurato per non usare la rete, su ogni
immagine con Content Credentials dentro il file. Una firma valida significa che
il file non risulta cambiato dalla firma, non che il suo contenuto sia vero.

Con --json e --csv gli avvisi vanno nello standard error. Per salvare il Report:
  imprinta scan --csv foto > report.csv`,
    jsonOrCsv: 'Usa --json oppure --csv, non entrambi.',
    unknownOption: (option) => `Opzione sconosciuta: ${option}`,
    notFound: (path) => `Non trovato: ${path}`,
    notFileOrFolder: (path) => `Non è un file né una cartella: ${path}`,
    badAddress: (address) => `Indirizzo non valido: ${address}`,
    credentials: (address) => `Questo indirizzo ha un nome utente o una password, che questo strumento non invia mai: ${address}`,
    noAddresses: (address) => `Questo è un indirizzo: ${address}. Prima scarica l’immagine, poi indica il file.`,
    missingValue: (option) => `${option} richiede un valore.`,
    noFolders: (path) => `Questa è una cartella: ${path}. Indica le immagini una per una: ogni marcatura è una dichiarazione su quell’immagine.`,
    originNeeded: 'Indica che cosa dichiarare: --origin generated (generata) oppure --origin edited (modificata).',
    badAiSystem: 'Il nome del sistema IA deve essere testo semplice, non vuoto e lungo al massimo 200 byte.',
    c2patool: {
      withoutVerify: '--c2patool dice solo dove si trova il programma: per controllare le firme aggiungi --verify-signatures.',
      notInstalled: 'c2patool, il programma che controlla le firme, non è stato trovato tra i programmi installati.',
      not_a_program: (path) => `Non è un programma che si può avviare: ${path}`,
      not_c2patool: (path) => `Questo programma non si avvia, o non è c2patool: ${path}`,
      ignores_settings: (path) =>
        `Questo c2patool non legge le impostazioni che gli impediscono di usare la rete, come può succedere con una versione vecchia, in un container o in una sandbox: ${path}`,
      unfinished_trial: (path) =>
        `Questo c2patool non ha finito la prova che precede la scansione, come può succedere quando si chiude all’improvviso o impiega più di 10 secondi: ${path}`,
      no_temporary_folder: (folder) => `Non è stato possibile creare la cartella temporanea che serve a c2patool in: ${folder}`,
      full_temporary_folder: (folder) => `Non è stato possibile scrivere i file che servono a c2patool nella cartella temporanea, che potrebbe essere piena: ${folder}`,
      install:
        'Per installare c2patool: https://github.com/contentauth/c2patool#installation. Se si trova già altrove, aggiungi --c2patool <percorso>.',
    },
  },
  marking: {
    outcomes: { marked: 'Marcata', unchanged: 'Già marcata', refused: 'Non marcata' },
    copy: (path) => `Copia marcata: ${path}`,
    inPlace: 'È stato modificato il file stesso.',
    nothingToWrite: 'Il file contiene già ciò che dichiari: non è stato scritto nulla.',
    refusals: {
      unsupported_format: () => 'La scrittura è possibile solo sulle immagini JPEG, PNG e WebP.',
      already_marked: () => 'Questa immagine risulta già generata o modificata con IA.',
      already_marked_without_name: () =>
        'Questa immagine risulta già generata o modificata con IA. Non è stato aggiunto nulla, nemmeno il nome di un sistema IA.',
      c2pa: () =>
        'Questa immagine ha una provenienza C2PA (un manifest incorporato o un riferimento a un manifest remoto). La scrittura ne invaliderebbe la firma, quindi non viene mai scritta.',
      different_source_type: (existing) =>
        `Il file contiene già un altro Digital Source Type, che non viene mai sostituito: ${existing}`,
      different_ai_system: (existing) => `Il file indica già un altro sistema IA, che non viene mai sostituito: ${existing}`,
      extended_xmp: () => 'Questa immagine ha Extended XMP, su cui questo strumento non scrive.',
      multiple_packets: () => 'Questa immagine ha più di un pacchetto XMP, quindi non è chiaro quale modificare.',
      unfillable: () =>
        'Questa immagine ha già uno dei campi da scrivere, ma vuoto, e ripetuto oppure in una forma che non si può compilare in sicurezza.',
      other_encoding: () =>
        'I metadati XMP di questa immagine dichiarano una codifica del testo diversa da UTF-8, quella in cui scrive questo strumento.',
      picture_index: () =>
        'Questo JPEG contiene altre immagini, per esempio un’anteprima, con il loro indice prima dei metadati XMP. La scrittura renderebbe sbagliato l’indice e altri programmi potrebbero non trovarle più.',
      malformed: () =>
        'Questa immagine ha una struttura danneggiata o metadati XMP illeggibili, quindi non si può scrivere in sicurezza.',
      too_large: () => 'Questa immagine o i suoi metadati XMP sono troppo grandi per scriverla in sicurezza.',
      unreadable: () => 'Non è stato possibile leggere il file, oppure è cambiato nel frattempo.',
      not_confirmed: () =>
        'Dalla lettura di controllo l’immagine non risulta dichiarare ciò che hai chiesto, quindi non è stato salvato nulla.',
      copy_exists: (path) => `Esiste già un file con il nome della copia, che non viene mai sovrascritto: ${path}`,
      not_saved: () =>
        'Non è stato possibile salvare il risultato. Controlla i permessi del file e della cartella e lo spazio libero.',
    },
    interrupted: 'Interrotto. I file non elencati sopra non sono stati marcati.',
  },
  page: {
    about: {
      title: 'Controlla se un’immagine dichiara l’IA',
      description:
        'Leggi i metadati delle tue immagini nel browser e trova i marcatori C2PA, IPTC e XMP che dichiarano l’IA. Nessun file viene inviato. Puoi anche dichiararla tu.',
    },
    otherLanguage: 'English',
    theme: {
      title: 'Tema',
      present: (theme) => `Tema: ${theme}`,
      names: { system: 'Sistema', light: 'Chiaro', dark: 'Scuro' },
      stored:
        'Quando la chiudi, la pagina ricorda solo il tema, se hai scelto Chiaro o Scuro, e la lingua, se l’hai cambiata. Restano in questo browser e non dicono nulla dei tuoi file.',
    },
    menu: {
      name: 'Sezioni',
      sections: { scan: 'Analizza', declare: 'Dichiara IA', how: 'Come funziona' },
      scanning: 'scansione in corso',
    },
    version: (version) => `Versione ${version}`,
    intro: 'Trova i marcatori di generazione con IA che i file immagine dichiarano nei metadati.',
    opening: {
      lead: 'Trova le immagini che dichiarano l’uso dell’IA, o dichiaralo tu.',
      site: 'Per controllare le immagini di una pagina web, esegui questo comando in un terminale, con il suo indirizzo al posto dell’esempio:',
      noScript: 'Per leggere i tuoi file questa pagina ha bisogno di JavaScript, che in questo browser è disattivato. Il comando imprinta funziona senza questa pagina.',
    },
    chooseFolder: 'Scegli una cartella',
    chooseFiles: 'Scegli dei file',
    dropHint: 'Oppure trascina file e cartelle in un punto qualsiasi della pagina.',
    uploadPrompt: 'Il browser potrebbe parlare di “caricamento”. Non viene inviato nulla: permette solo a questa pagina di leggere i file.',
    privacy: 'I tuoi file non lasciano mai questo dispositivo. Vengono letti nel browser e, una volta caricata, la pagina non fa richieste di rete.',
    resultLost: 'Dei tuoi file non viene salvato nulla. Se chiudi o ricarichi questa scheda, perdi il risultato.',
    listing: 'Elenco dei file in corso…',
    filesRead: (read, total) => `File letti: ${read} su ${total}`,
    percentRead: (percent) => `Letto il ${percent}% dei file.`,
    cancel: 'Annulla scansione',
    cancelling: 'Annullamento dopo il file in corso…',
    complete: (images) => `Scansione completata. Immagini: ${images}.`,
    cancelled: (images) => `Scansione annullata. Immagini: ${images}.`,
    failed: (images) => `Scansione interrotta da un errore imprevisto. Immagini: ${images}.`,
    seeReport: 'Vedi il Report',
    closeNotice: 'Chiudi l’avviso',
    report: 'Report',
    soFar: 'Finora',
    goTo: 'Vai a',
    sections: {
      look: {
        title: 'Da guardare',
        lead: 'Qui i metadati non bastano: serve il controllo di una persona.',
        none: 'Nulla di ciò che è stato letto chiede un controllo. I metadati si perdono facilmente, quindi questo non significa che nessuna immagine sia IA.',
      },
      declared: {
        title: 'IA già dichiarata',
        lead: 'Lo dice il file stesso. Prima di pubblicare queste immagini, valuta se e come dirlo a chi le vedrà.',
        none: 'Nessuna immagine dichiara IA in ciò che è stato letto. Questo non significa che nessuna sia IA.',
      },
      rest: {
        title: 'Il resto',
        lead: 'Nei metadati letti non è stato trovato alcun marcatore IA, oppure il formato non è supportato.',
        none: 'Non ci sono altre immagini.',
      },
    },
    toolGroups: 'Alcuni gruppi hanno il nome di uno strumento IA, perché i metadati lo nominano. Un nome non prova che sia stato usato.',
    groupTitles: {
      online: 'Content Credentials solo online',
      partly_read: 'Metadati letti solo in parte',
      c2pa: 'Content Credentials, senza nome dello strumento IA',
      iptc: 'IPTC, senza nome dello strumento IA',
      parameters: 'Impostazioni di un generatore IA, senza nome dello strumento',
      aigc: 'Etichetta AIGC, senza nome dello strumento IA',
    },
    groupAdvice: {
      review: 'Qualcosa fa pensare all’IA, ma non lo dice chiaramente. Guarda l’immagine e chiedi a chi l’ha creata.',
      online: 'Il file rimanda soltanto a informazioni conservate online, che non sono state lette e potrebbero dire altro. Controlla il file con uno strumento che legge le Content Credentials online.',
      partly_read: 'Non è stato possibile leggere una parte dei metadati, che potrebbe dire altro. Cerca il file originale, o chiedi a chi te l’ha mandato.',
      error: 'Il file non è stato letto per intero e potrebbe contenere un marcatore che qui non compare. Aprilo, o procurati una nuova copia dell’originale.',
      c2pa: 'Le Content Credentials dichiarano IA. La loro firma non è stata controllata.',
      iptc: 'Il campo IPTC dichiara IA, ma non nomina uno strumento. Se ti serve sapere quale, chiedi a chi le ha create.',
      parameters: 'Le impostazioni del generatore sono nel file e possono contenere il prompt: tienine conto prima di pubblicarle.',
      aigc: 'Portano l’etichetta che i fornitori cinesi scrivono sui contenuti IA.',
      no_marker: 'Questo non significa che non siano IA: i metadati si perdono facilmente. Se hai un dubbio, chiedi da dove vengono.',
      unsupported: 'In questi file lo strumento non ha cercato marcatori. Se esiste, controlla l’originale in JPEG, PNG, WebP, AVIF o HEIC.',
    },
    noMarkerElsewhere: (images) => `Altre immagini con questo stato sono in “Da guardare”, perché una parte di ciò che contengono non è stata letta: ${images}.`,
    onlineElsewhere: (images) => `Altre immagini con Content Credentials solo online sono in altri gruppi, secondo il loro stato: ${images}.`,
    reasons: {
      c2pa: 'Lo dicono le Content Credentials (firma non controllata)',
      ingredient: 'Le Content Credentials dichiarano IA per un’immagine usata per creare questa',
      iptc: 'Lo dice il campo IPTC',
      unclearSource: 'Il campo su come è stata creata non indica chiaramente l’IA',
      aigc: 'Lo dice l’etichetta AIGC',
      unclearAigc: 'Ha un’etichetta AIGC poco chiara',
      parameters: 'Contiene le impostazioni di un generatore IA',
      iptcAiField: 'È compilato un campo IPTC sull’IA',
      generator: 'Il software indicato ha il nome di uno strumento IA',
      mention: 'Un testo al suo interno menziona l’IA',
      unreadableC2pa: 'Ha Content Credentials che non è stato possibile leggere per intero',
      skipped: 'Non è stato possibile leggere una parte dei suoi metadati',
      unsupported: 'Non analizzata',
    },
    allImagesData: (images) => `Dati di tutte le immagini (${images})`,
    yes: 'sì',
    no: 'no',
    provenanceNote:
      'La presenza di metadati non significa che dichiarino IA, e “Né IPTC né C2PA” non significa che un’immagine non sia IA. “Non noto”: non è stato trovato nulla, ma l’immagine non è supportata o non è stata letta per intero. Quelle con C2PA solo online sono contate anche in “C2PA: sì”.',
    toolsNote:
      'Un nome non prova che lo strumento sia stato usato. Un’immagine conta una volta per ogni strumento che menziona, qualunque sia il suo stato: per questo i numeri possono essere diversi da quelli dei gruppi.',
    search: 'Cerca per nome o cartella',
    openAll: 'Apri tutto',
    closeAll: 'Chiudi tutto',
    partOf: (part, total) => `${part} su ${total}`,
    ofTotal: (total) => `su ${total}`,
    shownImages: (shown, total) => `Immagini: ${shown} su ${total}`,
    noneWithFilters: 'Nessuna immagine corrisponde a questi filtri.',
    removeFilter: (name) => `Rimuovi il filtro: ${name}`,
    clearFilters: 'Rimuovi i filtri',
    showMore: (images) => `Mostra altre (${images})`,
    thumbnailsNote: 'Le miniature servono solo a riconoscere le immagini. Lo stato viene dai metadati: lo strumento non guarda che cosa mostrano.',
    previousImage: 'Immagine precedente',
    nextImage: 'Immagine successiva',
    onlineOnly: 'C2PA solo online',
    downloadCsv: 'Scarica il CSV',
    csvHolds: 'Il CSV contiene tutte le immagini di questo Report, qualunque siano i filtri: aprilo in un foglio di calcolo per ordinarle.',
    csvFile: 'imprinta-report.csv',
    partialCsvFile: 'imprinta-report-parziale.csv',
    imageDetails: 'Dettagli dell’immagine',
    declare: {
      title: 'Dichiara l’uso dell’IA',
      cannot: 'Questa immagine non si può marcare',
      lead: 'Se sai che questa immagine è stata generata o modificata con IA, puoi scriverlo nei metadati di una copia. Viene registrato ciò che dichiari tu: lo strumento non lo controlla. Il file che hai scelto resta com’è.',
      origin: 'Che cosa dichiari?',
      originNeeded: 'Scegli che cosa dichiari.',
      aiSystem: 'Sistema IA usato (facoltativo)',
      badAiSystem: 'Il nome del sistema IA deve essere testo semplice, lungo al massimo 200 byte. Se non vuoi indicarlo, lascia il campo vuoto.',
      submit: 'Scarica la copia marcata',
      working: 'Preparazione della copia…',
      downloading: 'È pronta: cercala tra i download del browser. Non compare in questo Report.',
    },
    declareSection: {
      lead: 'Se sai che un’immagine è stata generata o modificata con IA, puoi scriverlo nei metadati di una copia.',
      steps: { image: 'L’immagine', declaration: 'La dichiarazione', copy: 'La copia' },
      choose: 'Scegli un’immagine',
      dropHint: 'Oppure trascinala in un punto qualsiasi della pagina. Una sola, in JPEG, PNG o WebP.',
      oneOnly: 'Una sola immagine alla volta: ogni dichiarazione riguarda un’immagine precisa. Non è cambiato nulla.',
      reading: 'Lettura dell’immagine…',
      another: 'Un’altra immagine',
      already: 'Questa immagine dichiara già l’IA',
      alreadyNothing: 'Non c’è nulla da aggiungere: ciò che il file dichiara non viene mai sostituito.',
      next: 'Avanti',
      noAiSystem: 'Nessun sistema IA indicato',
      change: 'Cambia',
      notChecked: 'Viene registrato ciò che dichiari tu: lo strumento non lo controlla. Il file che hai scelto resta com’è.',
      downloading: 'È pronta: cercala tra i download del browser. L’originale resta com’è.',
    },
    close: 'Chiudi',
    thirdPartyLicences: 'Licenze di terze parti (si apre in una nuova scheda)',
    newTab: 'si apre in una nuova scheda',
    commands: {
      scanFolder: 'npx imprinta@latest scan foto',
      scanPage: 'npx imprinta@latest scan https://example.com/articolo',
      install: 'npm install --global imprinta',
      scanInstalled: 'imprinta scan foto',
    },
    terminal: 'Terminale',
    copy: 'Copia',
    copied: 'Comando copiato.',
    notCopied: 'Il browser non ha permesso alla pagina di copiare. Seleziona il comando e copialo a mano.',
    howItWorks: {
      readTitle: 'Quali metadati vengono letti',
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
      declareTitle: 'Dichiarare l’IA',
      declare: [
        'In “Dichiara IA”, o nei dettagli di un’immagine del Report, puoi creare una copia che dichiara di essere stata generata o modificata con IA. Nei metadati XMP viene scritto il Digital Source Type di IPTC e, se lo indichi, il nome del sistema IA usato.',
        'È una tua dichiarazione: lo strumento la registra e non la controlla. L’originale resta com’è, e ciò che un file dichiara già non viene mai sostituito.',
      ],
      terminalTitle: 'Controllare le immagini dal terminale',
      terminal: {
        why: 'Questa pagina legge solo i file che scegli. Per controllare le immagini già online usa il comando imprinta, che richiede Node.js 24 o successivo.',
        withoutInstalling: 'Senza installarlo, per una cartella o per una pagina web:',
        installed: 'Se lo usi spesso, installalo. Poi lo aggiorni tu, con lo stesso comando che lo installa:',
        servedCopy: 'La copia inviata da un sito può aver perso i metadati: il file da controllare è l’originale.',
      },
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
