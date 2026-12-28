import { DETECTOR_VERSION } from '@imprinta/core';
import { useTexts } from './language.ts';

export function VersionBadge() {
  const { page } = useTexts();
  return (
    <p className="rounded-md border px-1 text-[0.6875rem]/4.5 text-muted-foreground tabular-nums sm:px-1.5 sm:text-xs/5">
      <span aria-hidden="true">v{DETECTOR_VERSION}</span>
      <span className="sr-only">{page.version(DETECTOR_VERSION)}</span>
    </p>
  );
}
