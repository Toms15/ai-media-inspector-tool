/*
 * The fixed vocabularies of Rules version 1.2. The values are those of the
 * plugin's shared corpus (tests/corpus/README.md), and of the JSON output.
 */

/** What the detector concluded about a file. No status means "not AI". */
export type DetectedStatus = 'generated' | 'edited' | 'review' | 'no_marker' | 'unsupported' | 'error';

/**
 * What kind of Marker a Signal is. The last three are information only: they
 * never decide the status.
 */
export type SignalKind =
  | 'digital_source_type'
  | 'aigc_label'
  | 'generation_parameters'
  | 'iptc_ai_field'
  | 'known_generator'
  | 'ai_mention'
  | 'iptc_ai_information'
  | 'ai_disclosure'
  | 'declared_watermark';

/**
 * The metadata structure a Signal was read from, whatever the image format. A
 * `png_property` is an XMP property in a PNG text chunk of its own.
 */
export type Container = 'xmp' | 'exif' | 'iptc' | 'c2pa' | 'png_text' | 'png_property' | 'jpeg_comment';

/** What an AIGC label (GB 45438-2025) says. An unreadable one is uncertain too. */
export type AigcLabel = 'generated' | 'uncertain';

export type Confidence = 'high' | 'medium' | 'low';

/**
 * What a Signal describes: the file itself, a C2PA ingredient that is
 * `parentOf` it or a `componentOf` it, or an ingredient whose relationship
 * cannot be told.
 */
export type Scope = 'active' | 'parent_of' | 'component_of' | 'ingredient';

/**
 * Whether the C2PA manifest's signature was checked. `untrusted` is valid, but
 * from an issuer that could not be verified.
 */
export type SignatureState = 'unsigned' | 'not_verified' | 'valid' | 'untrusted' | 'invalid';

/**
 * `failed` comes with the status `error`; `partial_read` with an AI status that
 * an intact container gave although another one was damaged.
 */
export type ErrorKind = 'failed' | 'partial_read';

/** What went wrong, as a stable code: the core holds no user-facing text. */
export type ErrorReason =
  | 'empty_file'
  | 'unreadable_file'
  | 'over_limit'
  | 'damaged_structure'
  | 'damaged_xmp'
  | 'damaged_exif'
  | 'damaged_iptc'
  | 'damaged_c2pa'
  | 'several_c2pa_stores'
  | 'unexpected';
