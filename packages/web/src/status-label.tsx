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
    <span className="flex min-w-0 gap-2">
      <Dot status={status} />
      {texts.statuses[status]}
    </span>
  );
}

interface StatusBadgeProps {
  readonly status: DetectedStatus;
  /** How many images have it, when it is not said of one. */
  readonly count?: string;
}

export function StatusBadge({ status, count }: StatusBadgeProps) {
  const texts = useTexts();
  return (
    <Badge variant="outline" className="items-start gap-1.5 text-left">
      <Dot status={status} />
      {count === undefined ? (
        texts.statuses[status]
      ) : (
        // In one line of text, so that the number goes under a long word instead of past the edge.
        <span className="min-w-0">
          {texts.statuses[status]} <span className="ml-0.5 tabular-nums">{count}</span>
        </span>
      )}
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
