import type { ReactNode } from 'react';
import { useTexts } from './language.ts';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.tsx';

/** What is read, what the tool cannot tell, and how to declare the use of AI. */
export function HowItWorks() {
  const texts = useTexts();
  const { intro, privacy, uploadPrompt, theme, howItWorks } = texts.page;
  const [onMetadata, onPixels, onLoss, onOnline, onCompliance] = howItWorks.limits;
  const { notVerified } = texts.details.explanations;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {/* What the page says before the first Scan, for who comes here after it. */}
      <p className="text-muted-foreground">{intro}</p>
      <Card>
        <CardContent className="grid gap-2">
          <p>{privacy}</p>
          <p>{uploadPrompt}</p>
          <p>{theme.stored}</p>
        </CardContent>
      </Card>
      <Topic title={howItWorks.readTitle}>
        <Points points={howItWorks.read} />
      </Topic>
      <Topic title={howItWorks.limitsTitle}>
        <Points points={[onMetadata, onPixels, onLoss, texts.noMarkerWarning, onOnline, notVerified, onCompliance]} />
      </Topic>
      <Topic title={howItWorks.declareTitle}>
        {howItWorks.declare.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </Topic>
    </div>
  );
}

function Topic({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>{title}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">{children}</CardContent>
    </Card>
  );
}

function Points({ points }: { readonly points: readonly string[] }) {
  return (
    <ul className="grid list-disc gap-2 pl-5 marker:text-muted-foreground">
      {points.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  );
}
