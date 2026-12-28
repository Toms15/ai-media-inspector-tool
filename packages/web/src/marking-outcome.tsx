import type { ReactNode } from 'react';
import type { MarkOutcome, Refused } from '@imprinta/core';
import { printable } from '@imprinta/report';
import { FileText } from './image-details.tsx';
import { useTexts } from './language.ts';

/** What came of Marker writing. `downloading` is said of a copy, after its name. */
export function Outcome({ outcome, copy, downloading }: { readonly outcome: MarkOutcome; readonly copy: string; readonly downloading: string }) {
  const { marking } = useTexts();
  if (outcome.outcome === 'unchanged') return <p>{marking.nothingToWrite}</p>;
  if (outcome.outcome === 'refused') return <Refusal heading={marking.outcomes.refused} refused={outcome} />;
  return (
    <Message heading={marking.copy('')}>
      <FileText text={printable(copy)} isAddress={false} />
      <p>{downloading}</p>
    </Message>
  );
}

export function Refusal({ heading, refused: { reason, existing } }: { readonly heading: string; readonly refused: Refused }) {
  const { marking } = useTexts();
  return (
    <Message heading={heading}>
      <p>{marking.refusals[reason]('')}</p>
      {existing !== null && <FileText text={printable(existing)} isAddress={false} />}
    </Message>
  );
}

export function Message({ heading, children }: { readonly heading: string; readonly children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1 wrap-anywhere">
      <p className="font-semibold">{heading}</p>
      {children}
    </div>
  );
}
