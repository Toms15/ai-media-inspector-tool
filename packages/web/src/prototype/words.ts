// PROTOTYPE, throwaway: the texts that the page does not have yet, and the page's own with the few that change.
import { TEXTS, type Language, type Texts } from '@imprinta/report';
import { createContext, useContext } from 'react';

export const VERSION = 'v1.2.0';

const it = {
  menu: 'Sezioni',
  sections: { scan: 'Analizza', declare: 'Dichiara IA', how: 'Come funziona' },
  otherLanguage: 'English',
  scanning: 'scansione in corso',
  seeReport: 'Vedi il Report',
  closeNotice: 'Chiudi l’avviso',
  declare: {
    lead: 'Se sai che un’immagine è stata generata o modificata con IA, puoi scriverlo nei metadati di una copia.',
    notChecked: 'Viene registrato ciò che dichiari tu: lo strumento non lo controlla. Il file che hai scelto resta com’è.',
    choose: 'Scegli un’immagine',
    dropHint: 'Oppure trascinala in un punto qualsiasi della pagina. Una sola, in JPEG, PNG o WebP.',
    oneOnly: 'Una sola immagine alla volta: ogni dichiarazione riguarda un’immagine precisa. Non è cambiato nulla.',
    reading: 'Lettura dell’immagine…',
    another: 'Un’altra immagine',
    file: 'Immagine',
    now: 'Stato attuale',
    cannot: 'Questa immagine non si può marcare',
    already: 'Questa immagine dichiara già l’IA',
    alreadyNothing: 'Non c’è nulla da aggiungere: ciò che il file dichiara non viene mai sostituito.',
    downloaded: 'È pronta: cercala tra i download del browser. L’originale resta com’è.',
    waiting: 'Qui dirai se è stata generata o modificata con IA, e con quale sistema. Prima scegli l’immagine.',
    next: 'Avanti',
    change: 'Cambia',
    noSystem: 'Nessun sistema IA indicato',
    steps: { image: 'L’immagine', declaration: 'La dichiarazione', copy: 'La copia' },
  },
  how: {
    title: 'Dichiarare l’IA',
    text: [
      'In “Dichiara IA”, o nei dettagli di un’immagine del Report, puoi creare una copia che dichiara di essere stata generata o modificata con IA. Nei metadati XMP viene scritto il Digital Source Type di IPTC e, se lo indichi, il nome del sistema IA usato.',
      'È una tua dichiarazione: lo strumento la registra e non la controlla. L’originale resta com’è, e ciò che un file dichiara già non viene mai sostituito.',
    ],
  },
  variants: { M: 'Mix: schede e passi', A: 'Schede e una colonna', B: 'Una riga e due riquadri', C: 'Colonna laterale e passi' },
  previousVariant: 'Variante precedente',
  nextVariant: 'Variante successiva',
};

export type Words = typeof it;

const en: Words = {
  menu: 'Sections',
  sections: { scan: 'Scan', declare: 'Declare AI', how: 'How it works' },
  otherLanguage: 'Italiano',
  scanning: 'Scan running',
  seeReport: 'See the Report',
  closeNotice: 'Close the notice',
  declare: {
    lead: 'If you know that an image was generated or edited with AI, you can write it in the metadata of a copy.',
    notChecked: 'It records what you declare: this tool does not check it. The file you chose stays as it is.',
    choose: 'Choose an image',
    dropHint: 'Or drop it anywhere on the page. Just one, in JPEG, PNG or WebP.',
    oneOnly: 'One image at a time: each declaration is about one precise image. Nothing has changed.',
    reading: 'Reading the image…',
    another: 'Another image',
    file: 'Image',
    now: 'Present status',
    cannot: 'This image cannot be marked',
    already: 'This image already declares AI',
    alreadyNothing: 'There is nothing to add: what the file declares is never replaced.',
    downloaded: 'It is ready: look for it in the browser’s downloads. The original stays as it is.',
    waiting: 'Here you will say whether it was generated or edited with AI, and with which system. Choose the image first.',
    next: 'Next',
    change: 'Change',
    noSystem: 'No AI system named',
    steps: { image: 'The image', declaration: 'The declaration', copy: 'The copy' },
  },
  how: {
    title: 'Declaring AI',
    text: [
      'In “Declare AI”, or in the details of an image of the Report, you can make a copy that declares that it was generated or edited with AI. IPTC’s Digital Source Type is written in its XMP metadata and, if you give it, the name of the AI system used.',
      'It is your declaration: this tool records it and does not check it. The original stays as it is, and what a file already declares is never replaced.',
    ],
  },
  variants: { M: 'Mix: tabs and steps', A: 'Tabs and one column', B: 'One row and two panes', C: 'Side column and steps' },
  previousVariant: 'Previous variant',
  nextVariant: 'Next variant',
};

export const WORDS: Readonly<Record<Language, Words>> = { it, en };
export const WordsContext = createContext<Words>(it);
export const useWords = () => useContext(WordsContext);

/** The page's texts, with the new name of a section of the Report. */
function renamed(texts: Texts, title: string): Texts {
  const { sections } = texts.page;
  return { ...texts, page: { ...texts.page, sections: { ...sections, declared: { ...sections.declared, title } } } };
}
export const PAGE_TEXTS: Readonly<Record<Language, Texts>> = {
  it: renamed(TEXTS.it, 'IA già dichiarata'),
  en: renamed(TEXTS.en, 'AI already declared'),
};
