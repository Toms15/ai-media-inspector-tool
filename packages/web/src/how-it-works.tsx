import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { Dialog, DialogContent, DialogTrigger } from './ui/dialog.tsx';

/** What is read, and what the tool cannot tell. */
export function HowItWorks() {
  const texts = useTexts();
  const { intro, privacy, uploadPrompt, howItWorks } = texts.page;
  const [onMetadata, onPixels, onLoss, onOnline, onCompliance] = howItWorks.limits;
  const { notVerified } = texts.details.explanations;
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>{howItWorks.title}</DialogTrigger>
      <DialogContent title={howItWorks.title}>
        {/* What the page says before the first Scan, for who comes back to it after. */}
        <p>{intro}</p>
        <p className="mt-2">{privacy}</p>
        <p className="mt-2">{uploadPrompt}</p>
        <Points title={howItWorks.readTitle} points={howItWorks.read} />
        <Points
          title={howItWorks.limitsTitle}
          points={[onMetadata, onPixels, onLoss, texts.noMarkerWarning, onOnline, notVerified, onCompliance]}
        />
      </DialogContent>
    </Dialog>
  );
}

function Points({ title, points }: { readonly title: string; readonly points: readonly string[] }) {
  return (
    <>
      <h3 className="mt-5 mb-2 font-semibold">{title}</h3>
      <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </>
  );
}
