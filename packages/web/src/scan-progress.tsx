import type { RefObject } from 'react';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { Card, CardContent, CardFooter } from './ui/card.tsx';
import { Progress, ProgressLabel } from './ui/progress.tsx';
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
    <Card>
      <CardContent>
        {/* With no files to read there is no share of them read. */}
        <Progress value={totalFiles ? filesRead : null} max={totalFiles || 1}>
          <ProgressLabel className="tabular-nums">
            {totalFiles === null ? page.listing : page.filesRead(number(filesRead), number(totalFiles))}
          </ProgressLabel>
        </Progress>
      </CardContent>
      <CardFooter>
        <Button ref={cancelButton} variant="outline" size="sm" disabled={isCancelling} onClick={onCancel}>
          {page.cancel}
        </Button>
      </CardFooter>
    </Card>
  );
}
