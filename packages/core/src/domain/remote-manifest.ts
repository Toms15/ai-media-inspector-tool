/** Longest URI accepted, in bytes. A longer one is no reference: cut, it would point elsewhere. */
const MAX_LENGTH = 255;

/**
 * An absolute `https` URI: a host of labels separated by dots (1 to 63 letters,
 * digits or inner hyphens each), an optional port, then printable ASCII only.
 */
const REMOTE_MANIFEST_URI =
  /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*(?::[0-9]{1,5})?(?:[/?#][\x21-\x7e]*)?$/i;

/** Whether an untrusted value counts as a Remote manifest reference (plugin ADR 0010). Anything else is as if absent. */
export function isRemoteManifestUri(value: string): boolean {
  return value.length <= MAX_LENGTH && REMOTE_MANIFEST_URI.test(value);
}
