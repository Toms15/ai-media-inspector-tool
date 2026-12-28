// PROTOTYPE, throwaway. B: the menu in the header's own row; the image, large, beside the form. Both places are there from the start.
import type { SyntheticEvent } from 'react';
import { classNames } from '../ui/class-names.ts';
import {
  AnotherButton, ChooseImage, Done, ImageName, ImageStatus, LanguageButton, Menu, NoForm, OneOnly, OriginField, Picture, Problem, SubmitButton, SystemField, Title,
  type ShellProps,
} from './parts.tsx';
import { useWords } from './words.ts';

const ENTRY = classNames(
  'flex min-h-9 items-center justify-center rounded-md px-1 text-sm text-muted-foreground hover:text-foreground sm:px-3',
  'aria-[current=page]:bg-background aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-input',
);

export function VariantB({ section, language, onLanguage, declare, isDropping, hasReport, scan, how, footer }: ShellProps) {
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-3 pb-24 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b pb-3 lg:flex-nowrap">
        <Title />
        {/* Under the title when they do not fit in one row, never behind a button. */}
        <Menu section={section} className="grid grid-cols-3 rounded-lg bg-muted p-0.5 max-lg:order-last max-lg:basis-full lg:ml-auto lg:flex" entry={ENTRY} />
        <LanguageButton language={language} onLanguage={onLanguage} />
      </header>
      <main>
        <div hidden={section !== 'scan'} className={hasReport ? '' : 'mx-auto max-w-3xl sm:pt-6'}>{scan}</div>
        <div hidden={section !== 'declare'} className="sm:pt-4">
          <TwoPanes declare={declare} isDropping={isDropping} />
        </div>
        <div hidden={section !== 'how'} className="mx-auto max-w-3xl sm:pt-6">{how}</div>
      </main>
      <footer className="grid gap-1.5 border-t pt-4 text-sm text-muted-foreground">{footer}</footer>
    </div>
  );
}

function TwoPanes({ declare, isDropping }: Pick<ShellProps, 'declare' | 'isDropping'>) {
  const words = useWords();
  const { image, refused, isDone } = declare;
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    void declare.submit();
  };
  return (
    <section aria-labelledby="declare-title" className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 md:gap-x-8">
      <div className="grid content-start gap-3">
        {!image && <ChooseImage declare={declare} isDropping={isDropping} className="md:min-h-96" />}
        {image && (
          <>
            <Picture key={declare.copy} image={image} className={classNames('h-36 md:h-80', isDropping && 'outline-2 outline-offset-2 outline-primary')} />
            <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
              <div className="grid min-w-0 flex-1 basis-48 gap-1">
                <ImageName image={image} />
                <ImageStatus image={image} />
              </div>
              {!isDone && <AnotherButton declare={declare} />}
            </div>
          </>
        )}
        <OneOnly declare={declare} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 max-md:border-t max-md:pt-4">
        <div className="grid gap-1.5">
          <h2 id="declare-title" className="text-xl font-semibold tracking-tight">{words.sections.declare}</h2>
          <p>{words.declare.lead}</p>
        </div>
        {!image && <p className="text-sm text-muted-foreground">{words.declare.waiting}</p>}
        {image && refused && <NoForm declare={declare} />}
        {image && isDone && <Done declare={declare} />}
        {image && !refused && !isDone && (
          <form noValidate onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4">
            <OriginField declare={declare} className="mt-1 grid" />
            <SystemField declare={declare} />
            <SubmitButton declare={declare} />
            <Problem declare={declare} />
          </form>
        )}
        <p className="text-sm text-muted-foreground">{words.declare.notChecked}</p>
      </div>
    </section>
  );
}
