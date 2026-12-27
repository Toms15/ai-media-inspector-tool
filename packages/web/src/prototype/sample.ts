// PROTOTYPE, throwaway: sample files. Pictures drawn on a canvas, with real metadata inside, that the real core then reads.
import type { FoundFile, Listing } from '../files.ts';
import { drawScene } from './sample-pictures.ts';
import aigcUncertain from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/aigc-xmp-other-value.jpg?url&inline';
import c2paCamera from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/c2pa-camera-capture.jpg?url&inline';
import c2paGenerated from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/c2pa-app11-segments.jpg?url&inline';
import c2paMissing from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/c2pa-segment-missing.jpg?url&inline';
import badXmp from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/xmp-not-well-formed.jpg?url&inline';
import partialRead from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/partial-read-xmp-kept.jpg?url&inline';
import a1111 from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/exif-usercomment-a1111.jpg?url&inline';
import mentions from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/mention-exif.jpg?url&inline';
import truncated from '../../../../vendor/ai-media-inspector/tests/corpus/jpeg/truncated-before-scan.jpg?url&inline';
import disclosure from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-ai-disclosure.png?url&inline';
import photoshopEdited from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-indefinite-length-photoshop.png?url&inline';
import openAi from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-software-agent-openai.png?url&inline';
import firefly from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-software-agent-firefly-v1.png?url&inline';
import watermark from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-watermark-trustmark.png?url&inline';
import unreadableStore from '../../../../vendor/ai-media-inspector/tests/corpus/png/c2pa-cabx-bad-crc.png?url&inline';
import comfyui from '../../../../vendor/ai-media-inspector/tests/corpus/png/comfyui-workflow-itxt.png?url&inline';
import skippedText from '../../../../vendor/ai-media-inspector/tests/corpus/png/property-damaged.png?url&inline';
import heicGenerated from '../../../../vendor/ai-media-inspector/tests/corpus/heic/children-at-cap.heic?url&inline';
import heicEdited from '../../../../vendor/ai-media-inspector/tests/corpus/heic/xmp-item-after-exif.heic?url&inline';
import heicPlain from '../../../../vendor/ai-media-inspector/tests/corpus/heic/no-items.heic?url&inline';
import avifGenerated from '../../../../vendor/ai-media-inspector/tests/corpus/avif/xmp-item.avif?url&inline';

/** What goes in a file: XMP of ours, the metadata of a corpus file, or a corpus file as it is, without a picture. */
type Content = { readonly xmp: Xmp } | { readonly corpus: string; readonly software?: string } | { readonly raw: string } | null;

interface Xmp {
  readonly source?: string;
  readonly software?: string;
  readonly system?: string;
  readonly description?: string;
  readonly remote?: string;
  readonly aigc?: boolean;
}

const GENERATED = 'trainedAlgorithmicMedia';
const EDITED = 'compositeWithTrainedAlgorithmicMedia';
const CAMERA = 'digitalCapture';
const REMOTE = 'https://manifests.example.com/urn-c2pa-5d1c';
const midjourney: Content = { xmp: { source: GENERATED, system: 'Midjourney' } };
const camera: Content = { xmp: { software: 'Capture One 23' } };
const lightroom: Content = { xmp: { software: 'Adobe Lightroom Classic 14.1' } };
const fill: Content = { xmp: { source: EDITED, software: 'Adobe Photoshop 26.1', system: 'Adobe Firefly' } };

/** Path, scene to draw, content. */
const SAMPLES: readonly (readonly [string, number, Content])[] = [
  ['Campagna primavera/Hero/hero-homepage-primavera-1920x1080.jpg', 0, midjourney],
  ['Campagna primavera/Hero/hero-homepage-primavera-1920x1080-v2.jpg', 0, midjourney],
  ['Campagna primavera/Hero/hero-alternativa tramonto.jpg', 1, fill],
  ['Campagna primavera/Hero/hero-mobile.png', 0, { corpus: openAi }],
  ['Campagna primavera/Hero/sfondo astratto lilla.png', 5, { corpus: firefly }],
  ['Campagna primavera/Social/storia-01-è-arrivata-la-primavera.jpg', 4, { xmp: { source: GENERATED, system: 'Google Gemini' } }],
  ['Campagna primavera/Social/storia-02-novità-in-città.jpg', 6, { xmp: { source: GENERATED, system: 'Google Gemini' } }],
  ['Campagna primavera/Social/storia-03.jpg', 4, { xmp: { source: EDITED, software: 'Canva' } }],
  ['Campagna primavera/Social/post_quadrato_definitivo_DEFINITIVO_approvato-dal-cliente_ultima-versione(3).jpg', 2, fill],
  ['Campagna primavera/Social/carosello 1.webp.png', 3, { corpus: comfyui }],
  ['Campagna primavera/Social/carosello 2.jpg', 3, { corpus: a1111 }],
  ['Campagna primavera/Social/carosello 3.jpg', 3, { corpus: a1111 }],
  ['Campagna primavera/Social/animazione-saldi.gif', 0, { raw: 'data:image/gif;base64,R0lGODdhAQABAPAAAOZ5TQAAACwAAAAAAQABAAACAkQBADs=' }],
  ['Catalogo prodotti/bottiglia-olio-500ml.jpg', 2, camera],
  ['Catalogo prodotti/bottiglia-olio-500ml-sfondo-esteso.jpg', 2, fill],
  ['Catalogo prodotti/bottiglia-olio-750ml.jpg', 2, camera],
  ['Catalogo prodotti/caffè-miscela-arabica.jpg', 3, camera],
  ['Catalogo prodotti/caffè-miscela-arabica_ritaglio.png', 3, null],
  ['Catalogo prodotti/tazza-ceramica-blu.jpg', 3, camera],
  ['Catalogo prodotti/tazza-ceramica-verde.jpg', 3, { xmp: { source: CAMERA, software: 'Capture One 23' } }],
  ['Catalogo prodotti/tazza-ceramica-rossa.png', 3, { corpus: photoshopEdited }],
  ['Catalogo prodotti/confezione regalo.jpg', 2, { xmp: { source: 'compositeSynthetic', software: 'Blender 4.3' } }],
  ['Catalogo prodotti/confezione regalo (render).jpg', 2, { xmp: { source: 'composite', software: 'Blender 4.3' } }],
  ['Catalogo prodotti/etichetta-vecchia.tif', 0, { raw: 'data:,II*%00%08%00%00%00' }],
  ['Catalogo prodotti/Stock/tavola-imbandita-stock-483920.jpg', 3, { xmp: { software: 'Adobe Photoshop 26.0', remote: REMOTE } }],
  ['Catalogo prodotti/Stock/cucina-luminosa-stock-771203.jpg', 6, { xmp: { software: 'Adobe Photoshop 26.0', remote: REMOTE } }],
  ['Catalogo prodotti/Stock/ingredienti-stock-100294.jpg', 5, { xmp: { software: 'Adobe Photoshop 25.12', remote: REMOTE } }],
  ['Catalogo prodotti/Stock/mercato-rionale-stock-558817.jpg', 6, { xmp: { source: GENERATED, remote: REMOTE } }],
  ['Evento Forlì/DSC_0101.jpg', 6, { corpus: c2paCamera, software: 'Leica M11-P v.2.1.0' }],
  ['Evento Forlì/DSC_0102.jpg', 1, { corpus: c2paCamera, software: 'Leica M11-P v.2.1.0' }],
  ['Evento Forlì/DSC_0103.jpg', 6, { corpus: c2paCamera, software: 'Leica M11-P v.2.1.0' }],
  ['Evento Forlì/DSC_0107.jpg', 1, lightroom],
  ['Evento Forlì/DSC_0108.jpg', 6, lightroom],
  ['Evento Forlì/DSC_0112.jpg', 1, lightroom],
  ['Evento Forlì/DSC_0115.jpg', 0, { corpus: badXmp }],
  ['Evento Forlì/DSC_0119 (copia recuperata).jpg', 0, { raw: truncated }],
  ['Evento Forlì/IMG_2201.heic', 0, { raw: heicPlain }],
  ['Evento Forlì/IMG_2202.heic', 0, { raw: heicEdited }],
  ['Evento Forlì/panoramica piazza.png', 6, { corpus: watermark }],
  ['Blog/2025/10 idee per la tavola.jpg', 3, null],
  ['Blog/2025/copertina-autunno.jpg', 1, { corpus: mentions }],
  ['Blog/2025/screenshot-whatsapp.jpg', 4, null],
  ['Blog/2026/copertina-perché-scegliere-il-km-zero.jpg', 1, { xmp: { software: 'Midjourney v7' } }],
  ['Blog/2026/copertina-newsletter-gennaio.jpg', 5, { xmp: { software: 'DALL-E 3' } }],
  ['Blog/2026/illustrazione-orto.png', 5, { corpus: disclosure }],
  ['Blog/2026/illustrazione-orto-2.avif', 5, { raw: avifGenerated }],
  ['Blog/2026/ritratto-astratto.jpg', 5, { xmp: { source: GENERATED, software: 'Leonardo.Ai' } }],
  ['Blog/2026/infografica-stagionalità.png', 4, null],
  ['Blog/2026/infografica-stagionalità_en.png', 4, { corpus: skippedText }],
  ['Da freelance/Consegna 1/collina-toscana.jpg', 1, { xmp: { description: 'Retouched with Midjourney and Photoshop', software: 'Adobe Photoshop 26.1' } }],
  ['Da freelance/Consegna 1/collina-toscana-notte.jpg', 1, { xmp: { aigc: true } }],
  ['Da freelance/Consegna 1/vigneto.jpg', 1, { corpus: aigcUncertain }],
  ['Da freelance/Consegna 1/vigneto_c2pa.jpg', 1, { corpus: c2paGenerated, software: 'Lightroom' }],
  ['Da freelance/Consegna 1/cascina.png', 6, { corpus: unreadableStore }],
  ['Da freelance/Consegna 2 – rivista/pane-e-olio.jpg', 3, { corpus: c2paMissing }],
  ['Da freelance/Consegna 2 – rivista/pane-e-olio-bis.jpg', 3, { corpus: partialRead }],
  ['Da freelance/Consegna 2 – rivista/IMG_0044.heic', 0, { raw: heicGenerated }],
  ['Da freelance/Consegna 2 – rivista/file vuoto.jpg', 0, { raw: 'data:,' }],
  ['Da freelance/Consegna 2 – rivista/terrazza.jpg', 6, { xmp: { source: CAMERA, software: 'Adobe Lightroom Classic 14.1' } }],
  ['Loghi e grafica/logo-orizzontale.png', 4, null],
  ['Loghi e grafica/logo-orizzontale-negativo.png', 4, null],
  ['Loghi e grafica/pattern-foglie.jpg', 5, { xmp: { source: GENERATED, software: 'Recraft' } }],
  ['Loghi e grafica/icona-spedizione.svg', 0, { raw: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 36"%3E%3Cpath d="M4 8h24v18H4zM28 14h9l7 7v5H28z" fill="%23567"/%3E%3Ccircle cx="13" cy="28" r="4"/%3E%3Ccircle cx="36" cy="28" r="4"/%3E%3C/svg%3E' }],
];

/** Every AI tool the core knows by name, as a Report writes them. */
const TOOLS = [
  ...['Midjourney', 'Adobe Firefly', 'ChatGPT', 'DALL-E', 'Google Gemini', 'Stable Diffusion', 'OpenAI', 'FLUX', 'Leonardo.Ai', 'Ideogram', 'Runway'],
  ...['Recraft', 'ComfyUI', 'Grok', 'Automatic1111', 'Seedream', 'Kling', 'Imagen', 'InvokeAI', 'NovelAI', 'Fooocus', 'SD.Next'],
];

/** The sample files, with others that name the first `tools` of the AI tools, some more often than others. */
export async function listManyTools(tools = TOOLS.length): Promise<Listing> {
  const { files, ...listing } = await listSample();
  const named = await Promise.all(
    TOOLS.slice(0, tools).flatMap((system, rank) =>
      Array.from({ length: Math.ceil(12 / (rank + 1)) }, (_, copy) =>
        makeFile([`Archivio immagini/Prova strumenti/${system.toLowerCase()}-${copy + 1}.jpg`, (rank + copy) % 7, { xmp: { source: GENERATED, system } }], rank * 12 + copy),
      ),
    ),
  );
  return { files: [...files, ...named], ...listing };
}

let made: Promise<readonly FoundFile[]> | null = null;

/** The sample files, as if a folder had been chosen: `images` of them, repeated in other folders when there are not enough. */
export async function listSample(images = SAMPLES.length): Promise<Listing> {
  made ??= Promise.all(SAMPLES.map(makeFile));
  const once = await made;
  const files = Array.from({ length: images }, (_, index): FoundFile => {
    const { path, open } = once[index % once.length]!;
    const copy = Math.floor(index / once.length);
    return { path: copy === 0 ? `Archivio immagini/${path}` : `Archivio immagini/Archivio ${String(copy).padStart(2, '0')}/${path}`, open };
  });
  files.sort((a, b) => (a.path.replaceAll('/', '\0') < b.path.replaceAll('/', '\0') ? -1 : 1));
  return { files, unreadableFolders: 0, isPartial: false };
}

async function makeFile([path, scene, content]: (typeof SAMPLES)[number], index: number): Promise<FoundFile> {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const file = new File([await bytesOf(name, scene, content, index)], name);
  return { path, open: () => file };
}

async function bytesOf(name: string, scene: number, content: Content, index: number): Promise<Uint8Array<ArrayBuffer>> {
  if (content && 'raw' in content) return bytesOfUrl(content.raw);
  const isPng = name.endsWith('.png');
  const picture = new Uint8Array(await (await drawScene(scene, index, isPng ? 'image/png' : 'image/jpeg')).arrayBuffer());
  if (!content) return picture;
  if ('xmp' in content) return joined(picture.subarray(0, 2), xmpSegment(content.xmp), picture.subarray(2));

  const donor = bytesOfUrl(content.corpus);
  if (content.software) rename(donor, content.software);
  // After the signature and IHDR in a PNG, and after the start marker in a JPEG.
  const at = isPng ? 33 : 2;
  return joined(picture.subarray(0, at), ...(isPng ? metadataChunks(donor) : metadataSegments(donor)), picture.subarray(at));
}

function bytesOfUrl(url: string): Uint8Array<ArrayBuffer> {
  const comma = url.indexOf(',');
  const data = url.slice(comma + 1);
  const text = url.slice(0, comma).endsWith(';base64') ? atob(data) : decodeURIComponent(data);
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

function joined(...parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** Puts a believable name in place of the corpus' own, of the same length, so that no size changes. For JPEG: a PNG chunk has a checksum. */
function rename(bytes: Uint8Array, software: string): void {
  const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  for (const old of ['Test Tool', 'Camera Firmware 1.4']) {
    if (old.length !== software.length) continue;
    for (let at = text.indexOf(old); at !== -1; at = text.indexOf(old, at + 1)) {
      for (let i = 0; i < old.length; i++) bytes[at + i] = software.charCodeAt(i);
    }
  }
}

/** The APP and comment segments of a JPEG, up to its picture. */
function metadataSegments(jpeg: Uint8Array): Uint8Array[] {
  const segments: Uint8Array[] = [];
  for (let at = 2; at + 4 <= jpeg.length && jpeg[at] === 0xff; ) {
    const marker = jpeg[at + 1]!;
    if (marker === 0xda || marker === 0xd9) break;
    const end = at + 2 + jpeg[at + 2]! * 256 + jpeg[at + 3]!;
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) segments.push(jpeg.subarray(at, end));
    at = end;
  }
  return segments;
}

/** The chunks of a PNG that are not its picture. */
function metadataChunks(png: Uint8Array): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  const view = new DataView(png.buffer, png.byteOffset, png.length);
  for (let at = 8; at + 12 <= png.length; ) {
    const end = at + 12 + view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (!['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS'].includes(type)) chunks.push(png.subarray(at, end));
    at = end;
  }
  return chunks;
}

function xmpSegment({ source, software, system, description, remote, aigc }: Xmp): Uint8Array {
  const properties = [
    source && `<Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/${source}</Iptc4xmpExt:DigitalSourceType>`,
    system && `<Iptc4xmpExt:AISystemUsed>${system}</Iptc4xmpExt:AISystemUsed>`,
    software && `<xmp:CreatorTool>${software}</xmp:CreatorTool>`,
    description && `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${description}</rdf:li></rdf:Alt></dc:description>`,
    remote && `<dcterms:provenance>${remote}</dcterms:provenance>`,
    aigc && `<TC260:AIGC>{"Label":"1","ContentProducer":"example"}</TC260:AIGC>`,
  ];
  const packet = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:TC260="http://www.tc260.org.cn/ns/AIGC/1.0/">${properties.filter(Boolean).join('')}</rdf:Description></rdf:RDF></x:xmpmeta>`;
  const payload = new TextEncoder().encode(`http://ns.adobe.com/xap/1.0/\0${packet}`);
  const size = payload.length + 2;
  return joined(Uint8Array.of(0xff, 0xe1, size >> 8, size & 0xff), payload);
}
