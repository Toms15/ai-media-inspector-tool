import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { flushSync } from 'react-dom';
import { cn } from 'cn';
import { CircleAlertIcon, DownloadIcon, ImageIcon, InfoIcon } from 'lucide-react';
import { imageReasons, printable } from '@imprinta/report';
import { DROPPING } from './choose-files.tsx';
import { DeclarationFields, useDeclarationForm, type DeclarationForm } from './declaration-fields.tsx';
import { chosenFile } from './files.ts';
import { FileText } from './image-details.tsx';
import { useTexts } from './language.ts';
import { Message, Outcome, Refusal } from './marking-outcome.tsx';
import { StatusBadge } from './status-label.tsx';
import { Thumbnail } from './thumbnail.tsx';
import { Badge } from './ui/badge.tsx';
import { Button } from './ui/button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card.tsx';
import { Empty, EmptyContent, EmptyDescription, EmptyMedia } from './ui/empty.tsx';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from './ui/item.tsx';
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
      <p className="text-muted-foreground">{words.lead}</p>
      {/* Both always there, so that they are announced: empty, the first takes no room, but is not hidden. The second is in sight in the steps. */}
      <div role="status" className="empty:absolute">
        {wrongDrops > 0 && <WrongDrop key={wrongDrops} />}
      </div>
      <p role="status" className="sr-only">
        {isReading && words.reading}
        {image && [image.name, texts.statuses[image.result.status], cannot].filter(Boolean).join('. ')}
      </p>
      {/* Without a marker, WebKit calls it a list only if told so. */}
      <ol role="list" className={cn('grid grid-cols-[minmax(0,1fr)] gap-4', isDropping && DROPPING)}>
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
  const box = useRef<HTMLDivElement>(null);
  // The steps can be longer than the window.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <div ref={box}>
      <Message icon={CircleAlertIcon} heading={declareSection.oneOnly} />
    </div>
  );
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
    <Empty className="border max-[16rem]:px-0">
      <EmptyMedia className="mb-0">
        <ImageIcon />
      </EmptyMedia>
      <EmptyContent>
        <Button ref={button} onClick={onChoose}>
          {words.choose}
        </Button>
      </EmptyContent>
      <EmptyDescription className="max-w-sm">{isReading ? words.reading : words.dropHint}</EmptyDescription>
    </Empty>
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
        <Item>
          <ItemMedia>
            <Thumbnail image={image} />
          </ItemMedia>
          <ImageFound image={image} />
          {!isDone && (
            <ItemActions className="sm:self-start">
              <Button size="sm" variant="outline" onClick={onAnother}>
                {words.another}
              </Button>
            </ItemActions>
          )}
        </Item>
      </Step>
      <Step number={2} title={words.steps.declaration} isOpen={!isDeclared}>
        {obstacle !== null ? (
          obstacle === 'declared' ? (
            <Message icon={InfoIcon} heading={words.already}>
              <p>{words.alreadyNothing}</p>
            </Message>
          ) : (
            <Refusal heading={declare.cannot} refused={obstacle} />
          )
        ) : isDeclared ? (
          <Item>
            <Declared form={form} />
            {!isDone && (
              <ItemActions>
                <Button size="sm" variant="outline" disabled={isWorking} onClick={onChange}>
                  {words.change}
                </Button>
              </ItemActions>
            )}
          </Item>
        ) : (
          <form noValidate onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-5">
            <DeclarationFields form={form} />
            <Button type="submit" className="max-sm:w-full">
              {words.next}
            </Button>
          </form>
        )}
      </Step>
      <Step number={3} title={words.steps.copy} isOpen={isDeclared}>
        {isDeclared && (
          <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3 wrap-anywhere">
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
                <Button disabled={isWorking} onClick={onDownload} className="max-sm:w-full">
                  <DownloadIcon data-icon="inline-start" />
                  {declare.submit}
                </Button>
                {/* Always there, so that what comes of it is announced: empty, it takes no room, but is not hidden. */}
                <div role="status" className="justify-self-stretch empty:absolute">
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
    <ItemContent className="min-w-0 basis-40">
      {/* A file name is hostile input: isolated, and shown with the spaces it has. */}
      <ItemTitle translate="no" className="wrap-anywhere whitespace-pre-wrap">
        <bdi>{name}</bdi>
      </ItemTitle>
      <StatusBadge status={result.status} />
      {[...imageReasons(texts, result), ...(meaning === null ? [] : [meaning])].map((text) => (
        <ItemDescription key={text}>{text}</ItemDescription>
      ))}
    </ItemContent>
  );
}

/** What is declared, in words. */
function Declared({ form: { origin, aiSystem } }: { readonly form: DeclarationForm }) {
  const { declareSection } = useTexts().page;
  return (
    <ItemContent className="min-w-0 basis-40 wrap-anywhere">
      {origin !== null && <StatusBadge status={origin} />}
      {aiSystem === '' ? (
        <ItemDescription>{declareSection.noAiSystem}</ItemDescription>
      ) : (
        <ItemTitle translate="no">
          <bdi>{printable(aiSystem)}</bdi>
        </ItemTitle>
      )}
    </ItemContent>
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
    <li aria-current={isOpen ? 'step' : undefined}>
      <Card className="max-[16rem]:[--card-spacing:--spacing(2)]">
        <CardHeader>
          <CardTitle className={isOpen ? undefined : 'text-muted-foreground'}>
            <h3 ref={heading} tabIndex={-1} className="flex w-fit max-w-full items-center gap-2 rounded-sm">
              <Badge variant={isOpen ? 'default' : 'outline'} className="size-6 shrink-0 px-0 tabular-nums">
                {number}
              </Badge>{' '}
              <span className="min-w-0 wrap-anywhere">{title}</span>
            </h3>
          </CardTitle>
        </CardHeader>
        {children && <CardContent>{children}</CardContent>}
      </Card>
    </li>
  );
}

/** Takes the focus as it appears, because the control that led to it has gone. */
function FocusedOnce({ children }: { readonly children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => takeFocus(box.current), []);
  return (
    <div ref={box} tabIndex={-1} className="w-full rounded-lg">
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
