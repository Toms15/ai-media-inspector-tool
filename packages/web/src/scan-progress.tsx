import type { RefObject } from 'react';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { Progress } from './ui/progress.tsx';
import type { Running } from './use-scan.ts';

interface ScanProgressProps {
  readonly running: Running;
  readonly onCancel: () => void;
  readonly cancelButton: RefObject<HTMLButtonElement | null>;
}

export function ScanProgress({ running, onCancel, cancelButton }: ScanProgressProps) {
  const { number, page } = useTexts();
  const { filesRead, totalFiles, isCancelling } = running;
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4">
      <p id="progress-label" className="text-sm tabular-nums">
        {totalFiles === null ? page.listing : page.filesRead(number(filesRead), number(totalFiles))}
      </p>
      {/* With no files to read there is no share of them read. */}
      <Progress aria-labelledby="progress-label" value={totalFiles ? filesRead : null} max={totalFiles || 1} />
      <Button
        ref={cancelButton}
        variant="outline"
        size="sm"
        className="justify-self-start"
        aria-disabled={isCancelling}
        onClick={onCancel}
      >
        {page.cancel}
      </Button>
    </div>
  );
}
