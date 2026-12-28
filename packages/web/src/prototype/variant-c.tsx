// PROTOTYPE, throwaway. C: the menu as a side column, and at the bottom of a phone; the section in three short steps, with a look back before the copy.
import type { ReactNode, SyntheticEvent } from 'react';
import { printable } from '@imprinta/report';
import { FileText } from '../image-details.tsx';
import { Thumbnail } from '../thumbnail.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import {
  AnotherButton, ChooseImage, Declared, Done, ImageName, ImageStatus, LanguageButton, LanguageSelect, Menu, NoForm, OneOnly, OriginField, Problem, SubmitButton, SystemField, Title,
  type ShellProps,
} from './parts.tsx';
import { COPY_ID } from './use-declare.ts';
import { useWords } from './words.ts';

const ENTRY = classNames(
  'flex min-h-13 items-center justify-center border-t-2 border-transparent px-1 text-sm text-muted-foreground hover:text-foreground',
  'aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground',
  'lg:min-h-9 lg:justify-start lg:rounded-md lg:border-0 lg:px-3 lg:hover:bg-muted/60 lg:aria-[current=page]:bg-muted',
);

export function VariantC({ section, language, onLanguage, declare, isDropping, hasReport, scan, how, footer }: ShellProps) {
  return (
    <div className="mx-auto max-w-[80rem] px-4 pt-3 pb-36 sm:px-6 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-x-8 lg:pb-24">
      <header className="flex items-center justify-between gap-2 border-b pb-3 lg:col-span-2">
        <Title />
        <div className="lg:hidden"><LanguageButton language={language} onLanguage={onLanguage} /></div>
        <div className="max-lg:hidden"><LanguageSelect language={language} onLanguage={onLanguage} /></div>
      </header>
      <Menu
        section={section}
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t bg-background lg:sticky lg:top-0 lg:z-auto lg:flex lg:flex-col lg:gap-1 lg:self-start lg:border-0 lg:pt-6"
        entry={ENTRY}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pt-4 lg:pt-6">
        <main>
          <div hidden={section !== 'scan'} className={hasReport ? '' : 'max-w-3xl'}>{scan}</div>
          <div hidden={section !== 'declare'} className="max-w-3xl"><Steps declare={declare} isDropping={isDropping} /></div>
          <div hidden={section !== 'how'} className="max-w-3xl">{how}</div>
        </main>
        <footer className="grid gap-1.5 border-t pt-4 text-sm text-muted-foreground">{footer}</footer>
      </div>
    </div>
  );
}

/** Also in M. */
export function Steps({ declare, isDropping }: Pick<ShellProps, 'declare' | 'isDropping'>) {
  const { declare: words, sections } = useWords();
  const { image, refused, isDone, isReviewing } = declare;
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (isReviewing) void declare.submit();
    else declare.review();
  };
  const isThird = image !== null && !refused && isReviewing;
  return (
    <section aria-labelledby="declare-title" className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid gap-1.5">
        <h2 id="declare-title" className="text-xl font-semibold tracking-tight">{sections.declare}</h2>
        <p>{words.lead}</p>
      </div>
      <OneOnly declare={declare} />
      <form noValidate onSubmit={onSubmit}>
        <ol role="list" className="divide-y rounded-xl border">
          <Step number={1} title={words.steps.image} isOpen={!image}>
            {!image && <ChooseImage declare={declare} isDropping={isDropping} />}
            {image && (
              <div className="flex flex-wrap items-start gap-3">
                <Thumbnail key={declare.copy} image={image} />
                <div className="grid min-w-0 flex-1 basis-32 gap-1 text-sm">
                  <ImageName image={image} />
                  <ImageStatus image={image} />
                </div>
                {!isDone && <div className="max-sm:basis-full"><AnotherButton declare={declare} /></div>}
              </div>
            )}
          </Step>
          <Step number={2} title={words.steps.declaration} isOpen={image !== null && !isThird}>
            {image && refused && <NoForm declare={declare} />}
            {image && !refused && !isThird && (
              <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4">
                <OriginField declare={declare} className="mt-1 flex flex-wrap gap-x-6" />
                <SystemField declare={declare} />
                <Button type="submit" className="max-sm:w-full">{words.next}</Button>
              </div>
            )}
            {isThird && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Declared declare={declare} />
                {!isDone && <Button size="sm" variant="outline" aria-disabled={declare.isWorking} onClick={() => !declare.isWorking && declare.unreview()}>{words.change}</Button>}
              </div>
            )}
          </Step>
          <Step number={3} title={words.steps.copy} isOpen={isThird}>
            {isThird && isDone && <Done declare={declare} isRepeated />}
            {isThird && !isDone && (
              <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3 text-sm wrap-anywhere">
                <p id={COPY_ID} tabIndex={-1} className="outline-none">{words.notChecked}</p>
                <FileText text={printable(declare.copy)} isAddress={false} />
                <SubmitButton declare={declare} />
                <Problem declare={declare} />
              </div>
            )}
          </Step>
        </ol>
      </form>
    </section>
  );
}

function Step({ number, title, isOpen, children }: { readonly number: number; readonly title: string; readonly isOpen: boolean; readonly children: ReactNode }) {
  return (
    <li aria-current={isOpen ? 'step' : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-3 px-4 py-3">
      <h3 className={classNames('flex items-center gap-2', isOpen ? 'font-semibold' : 'text-muted-foreground')}>
        <span className={classNames('flex size-6 items-center justify-center rounded-full border text-xs tabular-nums', isOpen ? 'border-foreground' : 'border-input')}>{number}</span>
        {title}
      </h3>
      <div className="empty:hidden sm:pl-8">{children}</div>
    </li>
  );
}
