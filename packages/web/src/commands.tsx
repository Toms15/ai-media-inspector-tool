import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { CheckIcon, CopyIcon, TerminalIcon } from 'lucide-react';
import { useTexts } from './language.ts';
import { Button } from './ui/button.tsx';
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockFooter, CodeBlockHeader, CodeBlockTitle } from './ui/code-block.tsx';

/** How long the button says that it has copied. */
const COPIED_MS = 2000;

/** Commands for the terminal, each with a button to copy it. They can always be selected by hand. */
export function Commands({ commands }: { readonly commands: readonly string[] }) {
  const { page } = useTexts();
  const [last, setLast] = useState<{ readonly command: string; readonly outcome: 'copied' | 'notCopied' } | null>(null);
  useEffect(() => {
    if (last?.outcome !== 'copied') return;
    const timer = setTimeout(() => setLast(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [last]);

  const copy = async (command: string) => {
    // At once, so that a second refusal is announced too, even when it comes with no wait.
    flushSync(() => setLast(null));
    try {
      // The browser can refuse, and has no clipboard at all for a page that is not served over HTTPS.
      await navigator.clipboard.writeText(command);
      setLast({ command, outcome: 'copied' });
    } catch {
      setLast({ command, outcome: 'notCopied' });
    }
  };
  /** A command by itself has its button in the header. */
  const alone = commands.length === 1 ? commands[0] : undefined;
  const copyButton = (command: string) => (
    <CodeBlockActions>
      <Button variant="ghost" size="sm" onClick={() => void copy(command)}>
        {last?.command === command && last.outcome === 'copied' ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
        <span>
          {/* Beside a command on a phone the icon is enough, so that the command is not broken in more places. */}
          <span className={alone === undefined ? 'max-[30rem]:sr-only' : undefined}>{page.copy}</span>
          {/* There can be more than one on the page. */}
          <span className="sr-only"> {command}</span>
        </span>
      </Button>
    </CodeBlockActions>
  );

  return (
    <CodeBlock className="text-left">
      <CodeBlockHeader>
        <CodeBlockTitle>
          <TerminalIcon />
          {page.terminal}
        </CodeBlockTitle>
        {alone !== undefined && copyButton(alone)}
      </CodeBlockHeader>
      {commands.map((command) =>
        alone !== undefined ? (
          <CodeBlockContent key={command}>{command}</CodeBlockContent>
        ) : (
          // Under one header, each has its button beside it.
          <div key={command} className="flex items-center gap-2 pr-3">
            <CodeBlockContent className="flex-1 pr-0">{command}</CodeBlockContent>
            {copyButton(command)}
          </div>
        ),
      )}
      {/* Always there, so that what it says is announced. Once copied, the icon says it to who sees it. */}
      <CodeBlockFooter aria-live="polite" className={last?.outcome === 'notCopied' ? undefined : 'sr-only'}>
        {last && page[last.outcome]}
      </CodeBlockFooter>
    </CodeBlock>
  );
}
