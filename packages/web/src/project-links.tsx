import { Fragment } from 'react';
import { cn } from 'cn';
import { ExternalLinkIcon } from 'lucide-react';
import { useTexts } from './language.ts';
import { buttonVariants } from './ui/button.tsx';

/** Named in plain text: their logos are trademarks. */
const PLACES = [
  ['GitHub', 'https://github.com/Toms15/imprinta-tool'],
  ['npm', 'https://www.npmjs.com/package/imprinta'],
] as const;

/** Where the tool is published. Each opens in a new tab, because leaving this one loses the Report, and is not told where the person comes from. */
export function ProjectLinks() {
  const { page } = useTexts();
  return PLACES.map(([name, address], index) => (
    <Fragment key={name}>
      {/* A link has less room inside after its icon than before its name. */}
      {index > 0 && <span aria-hidden="true" className="ml-1">·</span>}
      <a
        href={address}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'text-muted-foreground')}
      >
        {name}
        <span className="sr-only"> ({page.newTab})</span>
        <ExternalLinkIcon data-icon="inline-end" />
      </a>
    </Fragment>
  ));
}
