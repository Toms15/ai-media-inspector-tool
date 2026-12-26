import { trimBytes } from '../domain/text.ts';
import { decodeField } from './known-generators.ts';
import type { MentionSearch } from './mention-search.ts';

/** What a property is, and so the rule it follows, which is the one it has in XMP. */
type Kind = 'source_type' | 'software' | 'ai_system' | 'ai_field' | 'free_text';

export interface PngProperty {
  readonly kind: Kind;
  /** Its name without the prefix, as in XMP. */
  readonly field: string;
}

/**
 * The text chunks ImageMagick writes for the simple XMP properties of an image,
 * beside the XMP profile or, once that is dropped, alone. The keyword is the
 * property's name with the prefix the XMP used. No namespace is written, so it
 * is matched exactly, letter case included (plugin ADR 0016).
 */
export const PNG_PROPERTIES: ReadonlyMap<string, PngProperty> = new Map([
  ['Iptc4xmpExt:DigitalSourceType', { kind: 'source_type', field: 'DigitalSourceType' }],
  ['xmp:CreatorTool', { kind: 'software', field: 'CreatorTool' }],
  ['tiff:Software', { kind: 'software', field: 'Software' }],
  ['exif:Software', { kind: 'software', field: 'Software' }],
  ['Iptc4xmpExt:AISystemUsed', { kind: 'ai_system', field: 'AISystemUsed' }],
  ['Iptc4xmpExt:AIPromptInformation', { kind: 'ai_field', field: 'AIPromptInformation' }],
  ['Iptc4xmpExt:AISystemVersionUsed', { kind: 'ai_field', field: 'AISystemVersionUsed' }],
  ['Iptc4xmpExt:AIPromptWriterName', { kind: 'ai_field', field: 'AIPromptWriterName' }],
  ['photoshop:Credit', { kind: 'free_text', field: 'Credit' }],
  ['photoshop:Headline', { kind: 'free_text', field: 'Headline' }],
  ['photoshop:Instructions', { kind: 'free_text', field: 'Instructions' }],
]);

/** The property values the detector uses: untrusted text, except the names of the AI fields. */
export interface PngPropertyFacts {
  /** Distinct values. */
  readonly digitalSourceTypes: readonly string[];
  /** Values, with the key that tells whether two are the same. */
  readonly software: readonly ReturnType<typeof decodeField>[];
  /** Names of the IPTC AI fields that are filled in. */
  readonly iptcAiFields: ReadonlySet<string>;
  /** The AI systems named as used, only to look for listed names in them. */
  readonly aiSystems: readonly string[];
}

/**
 * What the property chunks of a file say; a blank one says nothing. All of
 * them, blank ones too, count towards the cap of `mentions` on the text of a
 * file, and one that does not fit is not read. The free text is searched here
 * and not given.
 */
export function readPngProperties(
  chunks: readonly { readonly property: PngProperty; readonly text: Uint8Array }[],
  mentions: MentionSearch,
): PngPropertyFacts {
  const sourceTypes = new Map<string, string>();
  const software: ReturnType<typeof decodeField>[] = [];
  const iptcAiFields = new Set<string>();
  const aiSystems: string[] = [];

  for (const { property, text } of chunks) {
    const { kind, field } = property;
    if (!mentions.admit('png_property', field, text.length)) continue;
    const trimmed = trimBytes(text);
    if (trimmed.length === 0) continue;

    switch (kind) {
      case 'free_text':
        mentions.search('png_property', field, trimmed);
        break;
      case 'source_type': {
        const { value, key } = decodeField(trimmed);
        sourceTypes.set(key, value);
        break;
      }
      case 'software':
        software.push(decodeField(trimmed));
        break;
      case 'ai_system':
        aiSystems.push(decodeField(trimmed).value);
        iptcAiFields.add(field);
        break;
      case 'ai_field':
        // The prompt, or a person's name: its text goes no further.
        iptcAiFields.add(field);
        break;
    }
  }
  return { digitalSourceTypes: [...sourceTypes.values()], software, iptcAiFields, aiSystems };
}
