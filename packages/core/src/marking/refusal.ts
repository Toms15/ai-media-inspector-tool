/** Why Marker writing leaves a file as it was, as a stable code: the core holds no user-facing text. */
export type RefusalReason =
  /** Not a JPEG, a PNG or a WebP. */
  | 'unsupported_format'
  /** The Detected status is already `generated` or `edited`. */
  | 'already_marked'
  /** Embedded C2PA or a Remote manifest reference: added bytes would break its signature. */
  | 'c2pa'
  | 'different_source_type'
  | 'different_ai_system'
  /** The XMP goes on in Extended XMP segments. */
  | 'extended_xmp'
  /** Several XMP packets: which one counts is ambiguous. */
  | 'multiple_packets'
  /** A property is there, blank, in a form that has no place for text. */
  | 'unfillable'
  /** A JPEG whose index of other pictures comes before the XMP: they would no longer be where it says. */
  | 'picture_index'
  /** The structure or the XMP is damaged. */
  | 'malformed'
  /** Something is over a cap, or would be once written. */
  | 'too_large'
  /** The file could not be read, or changed meanwhile. */
  | 'unreadable'
  /** The detector does not read the marker back from the result. */
  | 'not_confirmed';

/** Thrown by the writers of each format, and caught by `mark`. It never reaches the caller of the core. */
export class Refusal extends Error {
  readonly reason: RefusalReason;
  /** The value already in the file, untrusted, when it is the reason. */
  readonly existing: string | null;

  constructor(reason: RefusalReason, existing: string | null = null) {
    super(reason);
    this.reason = reason;
    this.existing = existing;
  }
}
