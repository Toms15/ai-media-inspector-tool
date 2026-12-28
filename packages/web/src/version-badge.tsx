import { DETECTOR_VERSION } from '@imprinta/core';
import { useTexts } from './language.ts';
import { Badge } from './ui/badge.tsx';

export function VersionBadge() {
  const { page } = useTexts();
  return (
    <Badge variant="outline" render={<p />} className="text-muted-foreground tabular-nums max-sm:px-1.5">
      <span aria-hidden="true">v{DETECTOR_VERSION}</span>
      <span className="sr-only">{page.version(DETECTOR_VERSION)}</span>
    </Badge>
  );
}
