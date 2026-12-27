/** The class names that apply, as one string. Of two that conflict neither wins for sure: do not pass both. */
export function classNames(...names: readonly (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}
