const COPY_SUFFIX = '-ai';

/** The name of the Marked copy of a file, from the file's own without its folder: `a.jpg` gives `a-ai.jpg`. */
export function copyName(name: string): string {
  const dot = name.lastIndexOf('.');
  // A dot at the start hides a file, and is not that of an extension.
  const end = dot > 0 ? dot : name.length;
  return name.slice(0, end) + COPY_SUFFIX + name.slice(end);
}
