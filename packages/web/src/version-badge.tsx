import { DETECTOR_VERSION } from '@imprinta/core';
import { useTexts } from './language.ts';

export function VersionBadge() {
  const { page } = useTexts();
  return (
    <p className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
      <span aria-hidden="true">v{DETECTOR_VERSION}</span>
      <span className="sr-only">{page.version(DETECTOR_VERSION)}</span>
    </p>
  );
}
