const COPY_SUFFIX = '-ai';

/** The name of the Marked copy of a file, from the file's own without its folder: `a.jpg` gives `a-ai.jpg`. */
export function copyName(name: string): string {
  const dot = name.lastIndexOf('.');
  // A dot at the start hides a file, and is not that of an extension.
  const end = dot > 0 ? dot : name.length;
  return name.slice(0, end) + COPY_SUFFIX + name.slice(end);
}

/**
 * The name of a Marked copy that a browser saves. Browsers change what a file
 * system may refuse, each in its own way: changed here first, the name is the
 * one the page shows. A dot or a space at an end is dropped by some of them.
 */
export function downloadedCopyName(name: string): string {
  return copyName(
    name
      .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Noncharacter_Code_Point}"%*:<>?\\|]/gu, '_')
      // Every space but the ideographic one (U+3000), ordinary in Japanese names, which browsers keep.
      .replace(/[ \u00a0\u1680\u2000-\u200a\u202f\u205f]+/g, ' ')
      .replace(/^[. ~]+|[. ]+$/g, ''),
  );
}
