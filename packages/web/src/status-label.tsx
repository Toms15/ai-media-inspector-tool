import type { DetectedStatus } from '@ai-media-inspector/core';
import { useTexts } from './language.ts';
import { classNames } from './ui/class-names.ts';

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
      {/* As high as a line, so that it stays beside the first one. */}
      <span aria-hidden="true" className="flex h-[1lh] items-center">
        <span className={classNames('size-2.5 rounded-full border-2', DOTS[status])} />
      </span>
      {texts.statuses[status]}
    </span>
  );
}
