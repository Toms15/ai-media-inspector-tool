import { useTexts } from './language.ts';

/** What is read, what the tool cannot tell, and how to declare the use of AI. */
export function HowItWorks() {
  const texts = useTexts();
  const { intro, privacy, uploadPrompt, theme, howItWorks } = texts.page;
  const [onMetadata, onPixels, onLoss, onOnline, onCompliance] = howItWorks.limits;
  const { notVerified } = texts.details.explanations;
  return (
    <div className="grid gap-5 text-sm">
      <div className="grid gap-2">
        {/* What the page says before the first Scan, for who comes here after it. */}
        <p>{intro}</p>
        <p>{privacy}</p>
        <p>{uploadPrompt}</p>
        <p>{theme.stored}</p>
      </div>
      <Points title={howItWorks.readTitle} points={howItWorks.read} />
      <Points
        title={howItWorks.limitsTitle}
        points={[onMetadata, onPixels, onLoss, texts.noMarkerWarning, onOnline, notVerified, onCompliance]}
      />
      <div className="grid gap-2">
        <h3 className="font-semibold">{howItWorks.declareTitle}</h3>
        {howItWorks.declare.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
    </div>
  );
}

function Points({ title, points }: { readonly title: string; readonly points: readonly string[] }) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </div>
  );
}
