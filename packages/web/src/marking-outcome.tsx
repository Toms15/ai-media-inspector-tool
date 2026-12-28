import type { ReactNode } from 'react';
import { CircleAlertIcon, DownloadIcon, InfoIcon, type LucideIcon } from 'lucide-react';
import type { MarkOutcome, Refused } from '@imprinta/core';
import { printable } from '@imprinta/report';
import { FileText } from './image-details.tsx';
import { useTexts } from './language.ts';
import { Alert, AlertDescription, AlertTitle } from './ui/alert.tsx';

/** What came of Marker writing. `downloading` is said of a copy, after its name. */
export function Outcome({ outcome, copy, downloading }: { readonly outcome: MarkOutcome; readonly copy: string; readonly downloading: string }) {
  const { marking } = useTexts();
  if (outcome.outcome === 'unchanged') return <Message icon={InfoIcon} heading={marking.nothingToWrite} />;
  if (outcome.outcome === 'refused') return <Refusal heading={marking.outcomes.refused} refused={outcome} />;
  return (
    <Message icon={DownloadIcon} heading={marking.copy('')}>
      <FileText text={printable(copy)} isAddress={false} />
      <p>{downloading}</p>
    </Message>
  );
}

export function Refusal({ heading, refused: { reason, existing } }: { readonly heading: string; readonly refused: Refused }) {
  const { marking } = useTexts();
  return (
    <Message icon={CircleAlertIcon} heading={heading}>
      <p>{marking.refusals[reason]('')}</p>
      {existing !== null && <FileText text={printable(existing)} isAddress={false} />}
    </Message>
  );
}

interface MessageProps {
  readonly icon: LucideIcon;
  readonly heading: string;
  readonly children?: ReactNode;
}

export function Message({ icon: Icon, heading, children }: MessageProps) {
  return (
    <Alert className="wrap-anywhere">
      <Icon />
      <AlertTitle>{heading}</AlertTitle>
      {children && <AlertDescription className="grid grid-cols-[minmax(0,1fr)] gap-1.5">{children}</AlertDescription>}
    </Alert>
  );
}
