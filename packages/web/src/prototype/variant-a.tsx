// PROTOTYPE, throwaway. A: tabs under the title; the section is one column, as the page before a Scan.
import type { SyntheticEvent } from 'react';
import { Thumbnail } from '../thumbnail.tsx';
import { classNames } from '../ui/class-names.ts';
import {
  AnotherButton, ChooseImage, Done, ImageName, ImageStatus, LanguageSelect, Menu, NoForm, OneOnly, OriginField, Problem, SubmitButton, SystemField, Title,
  type ShellProps,
} from './parts.tsx';
import { useWords } from './words.ts';

const TAB = classNames(
  '-mb-px flex min-h-11 items-center justify-center border-b-2 border-transparent px-1 text-sm text-muted-foreground hover:text-foreground sm:px-3',
  'aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground',
);

export function VariantA({ section, language, onLanguage, declare, isDropping, hasReport, scan, how, footer }: ShellProps) {
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-3 pb-24 sm:px-6">
      <header className="grid gap-1 border-b">
        <div className="flex min-h-8 items-center justify-between gap-4">
          <Title />
          <div className="max-sm:hidden"><LanguageSelect language={language} onLanguage={onLanguage} /></div>
        </div>
        <Menu section={section} className="grid grid-cols-3 sm:-ml-3 sm:flex" entry={TAB} />
      </header>
      <main>
        <div hidden={section !== 'scan'} className={hasReport ? '' : 'mx-auto max-w-3xl sm:pt-6'}>{scan}</div>
        <div hidden={section !== 'declare'} className="mx-auto max-w-3xl sm:pt-6">
          <OneColumn declare={declare} isDropping={isDropping} />
        </div>
        <div hidden={section !== 'how'} className="mx-auto max-w-3xl sm:pt-6">{how}</div>
      </main>
      <footer className="grid gap-3 border-t pt-4 text-sm text-muted-foreground">
        {footer}
        <div className="sm:hidden"><LanguageSelect language={language} onLanguage={onLanguage} /></div>
      </footer>
    </div>
  );
}

function OneColumn({ declare, isDropping }: Pick<ShellProps, 'declare' | 'isDropping'>) {
  const words = useWords();
  const { image, refused, isDone } = declare;
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void declare.submit();
  };
  return (
    <section aria-labelledby="declare-title" className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid gap-1.5">
        <h2 id="declare-title" className="text-xl font-semibold tracking-tight">{words.sections.declare}</h2>
        <p>{words.declare.lead}</p>
        <p className="text-sm text-muted-foreground">{words.declare.notChecked}</p>
      </div>
      <OneOnly declare={declare} />
      {!image && <ChooseImage declare={declare} isDropping={isDropping} className="sm:py-12" />}
      {image && (
        <>
          <div className={classNames('flex flex-wrap items-start gap-3 rounded-xl border bg-card px-4 py-3', isDropping && 'outline-2 outline-offset-2 outline-primary')}>
            <Thumbnail key={declare.copy} image={image} />
            <div className="grid min-w-0 flex-1 gap-1 text-sm">
              <ImageName image={image} />
              <ImageStatus image={image} />
            </div>
            {!isDone && <div className="max-sm:basis-full"><AnotherButton declare={declare} /></div>}
          </div>
          {refused && <NoForm declare={declare} />}
          {isDone && <Done declare={declare} />}
          {!refused && !isDone && (
            <form noValidate onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4">
              <OriginField declare={declare} className="mt-1 flex flex-wrap gap-x-6" />
              <SystemField declare={declare} />
              <SubmitButton declare={declare} />
              <Problem declare={declare} />
            </form>
          )}
        </>
      )}
    </section>
  );
}
