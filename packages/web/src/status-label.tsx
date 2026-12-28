import { cn } from 'cn';
import type { DetectedStatus } from '@imprinta/core';
import { useTexts } from './language.ts';
import { Badge } from './ui/badge.tsx';

/** The colour only repeats what the words beside it say. */
const DOTS: Readonly<Record<DetectedStatus, string>> = {
  generated: 'bg-generated border-generated',
  edited: 'bg-edited border-edited',
  review: 'bg-review border-review',
  no_marker: 'border-unread',
  unsupported: 'border-unread border-dotted',
  error: 'bg-error border-error',
};

export function StatusLabel({ status }: { readonly status: DetectedStatus }) {
  const texts = useTexts();
  return (
    <span className="inline-flex gap-2">
      <Dot status={status} />
      {texts.statuses[status]}
    </span>
  );
}

/** The status of one image, on its own. */
export function StatusBadge({ status }: { readonly status: DetectedStatus }) {
  const texts = useTexts();
  return (
    <Badge variant="outline" className="items-start gap-1.5 text-left">
      <Dot status={status} />
      {texts.statuses[status]}
    </Badge>
  );
}

/** As high as a line, so that it stays beside the first one. */
function Dot({ status }: { readonly status: DetectedStatus }) {
  return (
    <span aria-hidden="true" className="flex h-[1lh] shrink-0 items-center">
      <span className={cn('size-2.5 rounded-full border-2', DOTS[status])} />
    </span>
  );
}
