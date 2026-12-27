import type { DetectedStatus } from '@imprinta/core';
import { DETECTED_STATUSES, type Counts } from '@imprinta/report';
import { useTexts } from './language.ts';
import { classNames } from './ui/class-names.ts';

const FILLS: Readonly<Record<DetectedStatus, string>> = {
  generated: 'bg-generated',
  edited: 'bg-edited',
  review: 'bg-review',
  no_marker: 'bg-unread/45',
  // Hatched, because its grey is that of the one before.
  unsupported: 'border border-unread bg-[repeating-linear-gradient(45deg,var(--unread)_0_1px,transparent_1px_5px)]',
  error: 'bg-error',
};

interface StatusBarProps {
  readonly statuses: Counts['statuses'];
  readonly isThin?: boolean;
  /** A shortcut for the mouse: the same must be there as a button. */
  readonly onChoose?: (status: DetectedStatus) => void;
}

/** The share of each status. It repeats the counts that must stand beside it in words, so it is not announced. */
export function StatusBar({ statuses, isThin = false, onChoose }: StatusBarProps) {
  const texts = useTexts();
  return (
    <div aria-hidden="true" className={classNames('flex gap-0.5 overflow-hidden', isThin ? 'h-1.5 rounded-xs' : 'h-7 rounded-md')}>
      {DETECTED_STATUSES.filter((status) => statuses[status] > 0).map((status) => (
        <div
          key={status}
          title={`${texts.statuses[status]}: ${texts.number(statuses[status])}`}
          className={classNames(isThin ? 'min-w-0.5' : 'min-w-1.5', FILLS[status], onChoose && 'cursor-pointer hover:opacity-80')}
          style={{ flexGrow: statuses[status], flexBasis: 0 }}
          onClick={onChoose && (() => onChoose(status))}
        />
      ))}
    </div>
  );
}
