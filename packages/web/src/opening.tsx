import { cn } from 'cn';
import { PenLineIcon } from 'lucide-react';
import { TOOL_NAME } from '@imprinta/report';
import { ChooseButton, DROPPING, HAS_FOLDER_PICKER } from './choose-files.tsx';
import { Commands } from './commands.tsx';
import { useTexts } from './language.ts';
import { followLink } from './navigation.ts';
import { ProjectLinks } from './project-links.tsx';
import { buttonVariants } from './ui/button.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from './ui/empty.tsx';
import type { ListFiles } from './use-scan.ts';
import { VersionBadge } from './version-badge.tsx';

/**
 * The name of the tool, which the header then leaves out with the version: the page has one `h1`.
 * Smaller in a low window, where the choice of a folder must be in sight, and
 * with the text at 200% on a phone, where a word would not fit.
 */
export function OpeningTitle() {
  return (
    <h1 className="text-center text-3xl font-semibold tracking-tight text-balance wrap-anywhere max-[20rem]:text-2xl sm:tall:pt-4 sm:tall:text-5xl">
      {/* On a phone the second line starts from "AI". */}
      {TOOL_NAME.replace('AI ', 'AI\u00A0')}
    </h1>
  );
}

interface OpeningProps {
  readonly start: (list: ListFiles) => Promise<void>;
  /** Whether files are being dragged over the page. */
  readonly isDropping: boolean;
}

/** What "Scan" shows before the first Scan: what the tool does, and where to start. */
export function Opening({ start, isDropping }: OpeningProps) {
  const { page } = useTexts();
  const { opening } = page;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-center gap-4 tall:gap-8">
      <div className="grid justify-items-center gap-3 text-center text-balance">
        <p className="sm:tall:text-xl">{opening.lead}</p>
        {/* Before the buttons, so that it is read before any file is chosen. */}
        <p className="max-w-xl text-sm text-muted-foreground">{page.privacy}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <ChooseButton what={HAS_FOLDER_PICKER ? 'folder' : 'files'} start={start} size="lg" />
          <a
            href="#declare"
            className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}
            onClick={(event) => followLink(event, 'declare')}
          >
            <PenLineIcon data-icon="inline-start" />
            {page.menu.sections.declare}
          </a>
        </div>
      </div>
      <Empty className={cn('border p-4 tall:p-6', isDropping && DROPPING)}>
        {/* First, to be in sight without scrolling on a small phone and in a low window. */}
        {HAS_FOLDER_PICKER && (
          <EmptyContent>
            <ChooseButton what="files" start={start} variant="outline" />
          </EmptyContent>
        )}
        <EmptyHeader>
          <EmptyTitle>{page.dropHint}</EmptyTitle>
          <EmptyDescription>{page.uploadPrompt}</EmptyDescription>
        </EmptyHeader>
        <EmptyDescription>{page.resultLost}</EmptyDescription>
      </Empty>
      <div className="grid w-full max-w-xl justify-items-center gap-2">
        <p className="text-center text-sm text-balance text-muted-foreground">{opening.site}</p>
        <Commands commands={[page.commands.scanPage]} />
        <div className="flex flex-wrap items-center justify-center gap-y-1 pt-2 text-sm text-muted-foreground">
          <VersionBadge />
          {/* As far from the badge as from the name of the link, which has room around it. */}
          <span aria-hidden="true" className="ml-2.75">·</span>
          <ProjectLinks />
        </div>
      </div>
    </div>
  );
}
