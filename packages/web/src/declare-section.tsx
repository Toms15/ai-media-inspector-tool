import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { imageReasons, printable } from '@imprinta/report';
import { DeclarationFields, useDeclarationForm, type DeclarationForm } from './declaration-fields.tsx';
import { chosenFile } from './files.ts';
import { FileText } from './image-details.tsx';
import { useTexts } from './language.ts';
import { Message, Outcome, Refusal } from './marking-outcome.tsx';
import { StatusLabel } from './status-label.tsx';
import { Thumbnail } from './thumbnail.tsx';
import { Button } from './ui/button.tsx';
import { classNames } from './ui/class-names.ts';
import { DownloadIcon, FileIcon } from './ui/icons.tsx';
import type { ChosenImage, useChosenImage } from './use-chosen-image.ts';
import { useMarking } from './use-marking.ts';

interface DeclareSectionProps {
  readonly chosen: ReturnType<typeof useChosenImage>;
  /** Whether files are being dragged over the page. */
  readonly isDropping: boolean;
}

/** Marker writing for one image at a time, with no Report, in three steps. The rules are those of the form in the details. */
export function DeclareSection({ chosen, isDropping }: DeclareSectionProps) {
  const texts = useTexts();
  const { declare, declareSection: words } = texts.page;
  const { image, isReading, wrongDrops, choose, clear, forgetWrongDrops } = chosen;
  const chooseButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const onClick = (event: MouseEvent) => {
    forgetWrongDrops();
    // The second click of a double click: a step may have put another control under it, such as an origin or the download.
    if (event.detail > 1) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // The same, for Enter held down.
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  };
  const startAgain = () => {
    flushSync(clear);
    chooseButton.current?.focus();
  };
  const cannot = image?.obstacle === 'declared' ? words.already : image?.obstacle && declare.cannot;
  return (
    <div onClickCapture={onClick} onKeyDownCapture={onKeyDown} onChangeCapture={forgetWrongDrops} className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p>{words.lead}</p>
      {/* Both always there, so that they are announced: empty, the first takes no room, but is not hidden. The second is in sight in the steps. */}
      <div role="status" className="text-sm font-medium empty:absolute">
        {wrongDrops > 0 && <WrongDrop key={wrongDrops} />}
      </div>
      <p role="status" className="sr-only">
        {isReading && words.reading}
        {image && [image.name, texts.statuses[image.result.status], cannot].filter(Boolean).join('. ')}
      </p>
      {/* Without a marker, WebKit calls it a list only if told so. */}
      <ol role="list" className={classNames('divide-y rounded-xl border', isDropping && 'bg-muted outline-2 outline-offset-2 outline-primary')}>
        {image ? (
          // What was entered is about one image: it does not follow to another.
          <ImageSteps key={image.id} image={image} onAnother={startAgain} />
        ) : (
          <>
            <Step number={1} title={words.steps.image} isOpen>
              <ChooseImage onChoose={() => input.current?.click()} isReading={isReading} button={chooseButton} />
            </Step>
            <Step number={2} title={words.steps.declaration} />
            <Step number={3} title={words.steps.copy} />
          </>
        )}
      </ol>
      {/*
        Not in the first step, which can go away while the picker is open, and
        with it the image chosen there. No `accept`: with it a phone may convert
        the image, and its metadata would be lost.
      */}
      <input
        ref={input}
        type="file"
        hidden
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          // So that choosing the same file again is a change.
          currentTarget.value = '';
          if (file) void choose(chosenFile(file));
        }}
      />
    </div>
  );
}

function WrongDrop() {
  const { declareSection } = useTexts().page;
  const text = useRef<HTMLParagraphElement>(null);
  // The steps can be longer than the window.
  useEffect(() => {
    text.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return <p ref={text}>{declareSection.oneOnly}</p>;
}

interface ChooseImageProps {
  /** Opens the file picker. */
  readonly onChoose: () => void;
  readonly isReading: boolean;
  readonly button: RefObject<HTMLButtonElement | null>;
}

/** The button stays while an image is read: it keeps the focus, and is the way out of a file that takes long. */
function ChooseImage({ onChoose, isReading, button }: ChooseImageProps) {
  const { declareSection: words } = useTexts().page;
  return (
    <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-input bg-card px-4 py-8 text-center max-[16rem]:px-0">
      {/* On a phone with the text at 200% there is only room for its words. */}
      <Button ref={button} className="max-[16rem]:px-2" onClick={onChoose}>
        <FileIcon className="max-[16rem]:hidden" />
        {words.choose}
      </Button>
      <p className="max-w-prose text-sm text-muted-foreground">{isReading ? words.reading : words.dropHint}</p>
    </div>
  );
}

/** The steps for one image. Another one needs another `key`. */
function ImageSteps({ image, onAnother }: { readonly image: ChosenImage; readonly onAnother: () => void }) {
  const texts = useTexts();
  const { declare, declareSection: words } = texts.page;
  const { obstacle } = image;
  const form = useDeclarationForm();
  const { state, copy, start, clear } = useMarking(image);
  /** Whether the declaration is made, and the copy comes next. */
  const [isDeclared, setIsDeclared] = useState(false);
  const isWorking = state === 'working';
  const isDone = state !== null && !isWorking && state.outcome === 'marked';

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (form.check()) setIsDeclared(true);
  };
  const onChange = () => {
    if (isWorking) return;
    clear();
    setIsDeclared(false);
  };
  const onDownload = () => {
    const declaration = form.check();
    if (declaration) void start(declaration);
  };

  return (
    <>
      <Step number={1} title={words.steps.image}>
        <div className="flex flex-wrap items-start gap-3">
          <Thumbnail image={image} />
          <ImageFound image={image} />
          {!isDone && (
            <Button size="sm" variant="outline" className="max-sm:mt-1" onClick={onAnother}>
              {words.another}
            </Button>
          )}
        </div>
      </Step>
      <Step number={2} title={words.steps.declaration} isOpen={!isDeclared}>
        {obstacle !== null ? (
          <div className="rounded-xl border bg-card px-4 py-3 text-sm">
            {obstacle === 'declared' ? (
              <Message heading={words.already}>
                <p>{words.alreadyNothing}</p>
              </Message>
            ) : (
              <Refusal heading={declare.cannot} refused={obstacle} />
            )}
          </div>
        ) : isDeclared ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Declared form={form} />
            {!isDone && (
              <Button size="sm" variant="outline" aria-disabled={isWorking} onClick={onChange}>
                {words.change}
              </Button>
            )}
          </div>
        ) : (
          <form noValidate onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4">
            <DeclarationFields form={form} />
            <Button type="submit" className="max-sm:w-full">
              {words.next}
            </Button>
          </form>
        )}
      </Step>
      <Step number={3} title={words.steps.copy} isOpen={isDeclared}>
        {isDeclared && (
          <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3 text-sm wrap-anywhere">
            {isDone ? (
              <>
                <FocusedOnce>
                  <Outcome outcome={state} copy={copy} downloading={words.downloading} />
                </FocusedOnce>
                <Button variant="outline" onClick={onAnother}>
                  {words.another}
                </Button>
              </>
            ) : (
              <>
                <p>{words.notChecked}</p>
                <FileText text={printable(copy)} isAddress={false} />
                <Button aria-disabled={isWorking} onClick={onDownload} className="max-sm:w-full">
                  <DownloadIcon />
                  {declare.submit}
                </Button>
                {/* Always there, so that what comes of it is announced: empty, it takes no room, but is not hidden. */}
                <div role="status" className="empty:absolute">
                  {isWorking ? <p>{declare.working}</p> : state && <Outcome outcome={state} copy={copy} downloading={words.downloading} />}
                </div>
              </>
            )}
          </div>
        )}
      </Step>
    </>
  );
}

/** Its name and its present status, with why, and what the status alone could seem to say. */
function ImageFound({ image: { name, result } }: { readonly image: ChosenImage }) {
  const texts = useTexts();
  const meaning = texts.details.statusMeanings[result.status];
  return (
    <div className="grid min-w-0 flex-1 basis-32 gap-1 text-sm">
      {/* A file name is hostile input: isolated, and shown with the spaces it has. */}
      <p translate="no" className="font-medium wrap-anywhere whitespace-pre-wrap">
        <bdi>{name}</bdi>
      </p>
      <div>
        <StatusLabel status={result.status} />
        {[...imageReasons(texts, result), ...(meaning === null ? [] : [meaning])].map((text) => (
          <p key={text} className="text-xs text-muted-foreground">
            {text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** What is declared, in words. */
function Declared({ form: { origin, aiSystem } }: { readonly form: DeclarationForm }) {
  const { declareSection } = useTexts().page;
  return (
    <p className="min-w-0 text-sm wrap-anywhere">
      {origin !== null && <StatusLabel status={origin} />} ·{' '}
      {aiSystem === '' ? (
        <span className="text-muted-foreground">{declareSection.noAiSystem}</span>
      ) : (
        <bdi translate="no">{printable(aiSystem)}</bdi>
      )}
    </p>
  );
}

interface StepProps {
  readonly number: number;
  readonly title: string;
  readonly isOpen?: boolean;
  readonly children?: ReactNode;
}

/** The title of a step that opens takes the focus. Not of the first, which is open from the start: its button does. */
function Step({ number, title, isOpen = false, children }: StepProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (isOpen && number > 1) takeFocus(heading.current);
  }, [isOpen, number]);
  return (
    <li aria-current={isOpen ? 'step' : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-3 px-4 py-3 max-[16rem]:px-2">
      <h3 ref={heading} tabIndex={-1} className={classNames('flex w-fit max-w-full items-center gap-2', isOpen ? 'font-semibold' : 'text-muted-foreground')}>
        <span className={classNames('flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums', isOpen ? 'border-foreground' : 'border-input')}>
          {number}
        </span>{' '}
        <span className="min-w-0 wrap-anywhere">{title}</span>
      </h3>
      {children && <div className="sm:pl-8">{children}</div>}
    </li>
  );
}

/** Takes the focus as it appears, because the control that led to it has gone. */
function FocusedOnce({ children }: { readonly children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => takeFocus(box.current), []);
  return (
    <div ref={box} tabIndex={-1} className="rounded-sm">
      {children}
    </div>
  );
}

/** Gives the focus to what comes next, with its step in sight. Who has gone elsewhere on the page meanwhile keeps it. */
function takeFocus(element: HTMLElement | null): void {
  const focused = document.activeElement;
  if (!element || (focused !== document.body && focused?.closest('section') !== element.closest('section'))) return;
  element.closest('li')?.scrollIntoView({ block: 'nearest' });
  element.focus();
}
