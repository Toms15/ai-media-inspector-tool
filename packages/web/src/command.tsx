import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useTexts } from './language.ts';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupText } from './ui/input-group.tsx';

/** How long the button says that it has copied. */
const COPIED_MS = 2000;

/** A command for the terminal, with a button to copy it. It can always be selected by hand. */
export function Command({ children: command }: { readonly children: string }) {
  const { page } = useTexts();
  const [outcome, setOutcome] = useState<'copied' | 'notCopied' | null>(null);
  useEffect(() => {
    if (outcome !== 'copied') return;
    const timer = setTimeout(() => setOutcome(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [outcome]);

  const copy = async () => {
    // So that a second refusal is announced too.
    setOutcome(null);
    try {
      // The browser can refuse, and has no clipboard at all for a page that is not served over HTTPS.
      await navigator.clipboard.writeText(command);
      setOutcome('copied');
    } catch {
      setOutcome('notCopied');
    }
  };

  return (
    <div className="w-full text-left">
      <InputGroup>
        <InputGroupAddon className="min-w-0 flex-1 justify-start">
          <InputGroupText className="font-mono font-normal text-foreground">
            {command}
          </InputGroupText>
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          <InputGroupButton onClick={() => void copy()}>
            {outcome === 'copied' ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
            <span>
              {page.copy}
              {/* There can be more than one on the page. */}
              <span className="sr-only"> {command}</span>
            </span>
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {/* Always there, so that what it says is announced. Once copied, the icon says it to who sees it. */}
      <p aria-live="polite" className={outcome === 'notCopied' ? 'mt-1.5 text-sm' : 'sr-only'}>
        {outcome && page[outcome]}
      </p>
    </div>
  );
}
