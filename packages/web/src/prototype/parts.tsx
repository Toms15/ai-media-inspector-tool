// PROTOTYPE, throwaway: the pieces that the variants put together, each in its own way.
import { useEffect, useRef, type ReactNode } from 'react';
import { imageReasons, printable, Thumbnails, TOOL_NAME, type Language } from '@imprinta/report';
import type { Dimensions, MarkOutcome } from '@imprinta/core';
import { listPicked } from '../files.ts';
import { FileText } from '../image-details.tsx';
import { useTexts } from '../language.ts';
import type { ListedImage } from '../report-images.ts';
import { StatusLabel } from '../status-label.tsx';
import { Button } from '../ui/button.tsx';
import { classNames } from '../ui/class-names.ts';
import { DownloadIcon, FileIcon } from '../ui/icons.tsx';
import { NativeSelect } from '../ui/native-select.tsx';
import { SECTIONS, type SectionName } from './use-section.ts';
import { CHOOSE_ID, DONE_ID, IMAGE_ID, NAME_ID, ORIGIN_ID, type Declare, type Origin } from './use-declare.ts';
import { useWords, VERSION } from './words.ts';

export interface ShellProps {
  readonly section: SectionName;
  readonly language: Language;
  readonly onLanguage: (language: Language) => void;
  readonly declare: Declare;
  readonly isDropping: boolean;
  /** Whether the Scan section has a Report, and wants the whole width. */
  readonly hasReport: boolean;
  readonly scan: ReactNode;
  readonly how: ReactNode;
  readonly footer: ReactNode;
  /** Whether a Scan is running. */
  readonly isScanning: boolean;
  /** That a Scan has ended while another section was open. Null when there is nothing to say. */
  readonly notice: string | null;
  readonly onCloseNotice: () => void;
}

export function Title() {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <h1 className="text-[0.95rem] font-semibold tracking-tight sm:text-lg">{TOOL_NAME}</h1>
      <span className="shrink-0 rounded-md border px-1.5 text-xs/5 text-muted-foreground tabular-nums">{VERSION}</span>
    </div>
  );
}

export function LanguageSelect({ language, onLanguage }: Pick<ShellProps, 'language' | 'onLanguage'>) {
  const { page } = useTexts();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span>{page.language}</span>
      <NativeSelect value={language} onChange={({ target }) => onLanguage(target.value === 'it' ? 'it' : 'en')}>
        <option value="en" lang="en">English</option>
        <option value="it" lang="it">Italiano</option>
      </NativeSelect>
    </label>
  );
}

/** With two languages, one button is enough. */
export function LanguageButton({ language, onLanguage }: Pick<ShellProps, 'language' | 'onLanguage'>) {
  const other = language === 'it' ? 'en' : 'it';
  const { otherLanguage } = useWords();
  return (
    <Button size="sm" variant="outline" lang={other} title={otherLanguage} aria-label={otherLanguage} onClick={() => onLanguage(other)}>
      {other.toUpperCase()}
    </Button>
  );
}

/** The three entries: links, because each has an address. */
export function Menu({ section, className, entry, isScanning = false }: {
  readonly section: SectionName;
  readonly className: string;
  readonly entry: string;
  /** Puts a sign on the Scan while another section is open. */
  readonly isScanning?: boolean;
}) {
  const words = useWords();
  return (
    <nav aria-label={words.menu} className={className}>
      {SECTIONS.map((name) => (
        <a key={name} href={`#${name}`} aria-current={name === section ? 'page' : undefined} className={entry}>
          {words.sections[name]}
          {isScanning && name === 'scan' && section !== 'scan' && (
            <>
              <span aria-hidden="true" className="ml-1.5 size-2 shrink-0 rounded-full bg-foreground motion-safe:animate-pulse" />
              <span className="sr-only"> ({words.scanning})</span>
            </>
          )}
        </a>
      ))}
    </nav>
  );
}

export function Points({ title, points }: { readonly title: string; readonly points: readonly string[] }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="grid list-disc gap-1.5 pl-5 marker:text-muted-foreground">
        {points.map((point) => <li key={point}>{point}</li>)}
      </ul>
    </section>
  );
}

/** Chooses ONE image: the picker has no `multiple`, and a drop of more is answered with a message. */
export function ChooseImage({ declare, isDropping, className }: { readonly declare: Declare; readonly isDropping: boolean; readonly className?: string }) {
  const { declare: words } = useWords();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={classNames(
        'grid content-center justify-items-center gap-3 rounded-xl border border-dashed border-input px-4 py-8 text-center',
        isDropping ? 'bg-muted outline-2 outline-offset-2 outline-primary' : 'bg-card',
        className,
      )}
    >
      {declare.isReading ? (
        <p>{words.reading}</p>
      ) : (
        <>
          <Button id={CHOOSE_ID} onClick={() => input.current?.click()}>
            <FileIcon />
            {words.choose}
          </Button>
          <p className="max-w-prose text-sm text-muted-foreground">{words.dropHint}</p>
        </>
      )}
      <input
        ref={input}
        type="file"
        hidden
        onChange={({ currentTarget }) => {
          if (!currentTarget.files?.length) return;
          const listing = listPicked(currentTarget.files);
          currentTarget.value = '';
          void declare.pick(() => listing);
        }}
      />
    </div>
  );
}

/** Always there, so that it is announced. */
export function OneOnly({ declare }: { readonly declare: Declare }) {
  const words = useWords();
  return (
    <p role="status" className="text-sm font-medium empty:hidden">
      {declare.isTooMany && words.declare.oneOnly}
    </p>
  );
}

/** A file name is hostile input: isolated, and shown with the spaces it has. */
export function ImageName({ image }: { readonly image: ListedImage }) {
  return (
    <p id={IMAGE_ID} tabIndex={-1} translate="no" className="font-medium wrap-anywhere whitespace-pre-wrap outline-none">
      <bdi>{image.name}</bdi>
    </p>
  );
}

export function ImageStatus({ image }: { readonly image: ListedImage }) {
  const texts = useTexts();
  return (
    <div className="text-sm">
      <StatusLabel status={image.result.status} />
      {imageReasons(texts, image.result).map((reason) => <p key={reason} className="text-xs text-muted-foreground">{reason}</p>)}
    </div>
  );
}

export function AnotherButton({ declare, isMain = false }: { readonly declare: Declare; readonly isMain?: boolean }) {
  const words = useWords();
  return (
    <Button size={isMain ? 'default' : 'sm'} variant="outline" onClick={declare.clear}>
      {words.declare.another}
    </Button>
  );
}

/** In place of the form: why there is none. */
export function NoForm({ declare: { image, refused } }: { readonly declare: Declare }) {
  const { marking } = useTexts();
  const { declare: words } = useWords();
  if (!image || !refused) return null;
  const { status } = image.result;
  const isDeclared = status === 'generated' || status === 'edited';
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-xl border bg-card px-4 py-3 text-sm wrap-anywhere">
      <h3 className="font-semibold">{isDeclared ? words.already : words.cannot}</h3>
      {isDeclared ? <p>{words.alreadyNothing}</p> : <p>{marking.refusals[refused.reason]('')}</p>}
      {!isDeclared && refused.existing !== null && <FileText text={printable(refused.existing)} isAddress={false} />}
    </div>
  );
}

const ORIGINS: readonly Origin[] = ['generated', 'edited'];

export function OriginField({ declare, className }: { readonly declare: Declare; readonly className: string }) {
  const texts = useTexts();
  const { origin, isOriginMissing, isWorking } = declare;
  const words = texts.page.declare;
  return (
    <fieldset role="radiogroup" aria-required="true" aria-invalid={isOriginMissing} aria-describedby={isOriginMissing ? 'origin-error' : undefined}>
      <legend className="font-medium">{words.origin}</legend>
      <div className={className}>
        {ORIGINS.map((value, index) => (
          <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2">
            <input
              id={index === 0 ? ORIGIN_ID : undefined}
              type="radio"
              name="declare-origin"
              checked={origin === value}
              aria-disabled={isWorking}
              onChange={() => declare.setOrigin(value)}
              className="size-4 cursor-pointer accent-primary"
            />
            {texts.statuses[value]}
          </label>
        ))}
      </div>
      {isOriginMissing && <p id="origin-error" className="mt-1 font-medium text-error">{words.originNeeded}</p>}
    </fieldset>
  );
}

export function SystemField({ declare }: { readonly declare: Declare }) {
  const words = useTexts().page.declare;
  const { aiSystem, isNameWrong, isWorking } = declare;
  return (
    <div className="w-full sm:max-w-sm">
      <label htmlFor={NAME_ID} className="font-medium">{words.aiSystem}</label>
      <input
        id={NAME_ID}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={aiSystem}
        readOnly={isWorking}
        aria-invalid={isNameWrong}
        aria-describedby={isNameWrong ? 'name-error' : undefined}
        onChange={({ target }) => declare.setAiSystem(target.value)}
        // 16 pixels on a phone, or iOS zooms the page in.
        className="mt-1 block h-10 w-full rounded-lg border border-input bg-background px-3 aria-invalid:border-error max-sm:text-base"
      />
      {isNameWrong && <p id="name-error" className="mt-1 font-medium text-error">{words.badAiSystem}</p>}
    </div>
  );
}

export function SubmitButton({ declare }: { readonly declare: Declare }) {
  const { page } = useTexts();
  return (
    <Button type="submit" aria-disabled={declare.isWorking} className="max-sm:w-full">
      <DownloadIcon />
      {page.declare.submit}
    </Button>
  );
}

/** What stopped the copy, or that it is being made. Always there, so that it is announced. */
export function Problem({ declare: { outcome } }: { readonly declare: Declare }) {
  const { marking, page } = useTexts();
  const text = (state: MarkOutcome | 'working' | null): ReactNode => {
    if (state === null) return null;
    if (state === 'working') return <p>{page.declare.working}</p>;
    if (state.outcome === 'marked') return null;
    if (state.outcome === 'unchanged') return <p>{marking.nothingToWrite}</p>;
    return (
      <>
        <p className="font-semibold">{marking.outcomes.refused}</p>
        <p>{marking.refusals[state.reason]('')}</p>
        {state.existing !== null && <FileText text={printable(state.existing)} isAddress={false} />}
      </>
    );
  };
  return <div role="status" className="grid grid-cols-[minmax(0,1fr)] gap-1 text-sm wrap-anywhere empty:hidden">{text(outcome)}</div>;
}

/** What is declared, in words. */
export function Declared({ declare: { origin, aiSystem } }: { readonly declare: Declare }) {
  const words = useWords();
  if (origin === null) return null;
  return (
    <p className="text-sm wrap-anywhere">
      <StatusLabel status={origin} /> · {aiSystem === '' ? <span className="text-muted-foreground">{words.declare.noSystem}</span> : <bdi translate="no">{printable(aiSystem)}</bdi>}
    </p>
  );
}

/** In place of the form, after the download. */
export function Done({ declare, isRepeated = false }: {
  readonly declare: Declare;
  /** Whether what was declared is already in sight. */
  readonly isRepeated?: boolean;
}) {
  const { marking } = useTexts();
  const words = useWords();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-2 text-sm wrap-anywhere">
      <p id={DONE_ID} tabIndex={-1} className="font-semibold outline-none">{marking.copy('')}</p>
      <FileText text={printable(declare.copy)} isAddress={false} />
      {!isRepeated && <Declared declare={declare} />}
      <p>{words.declare.downloaded}</p>
      <AnotherButton declare={declare} isMain />
    </div>
  );
}

const SIDE = 960;

/** Larger than the thumbnail of a row, and whole. Of its own, but with the same limits. */
const pictures = new Thumbnails(async (file: Blob, { width, height }: Dimensions) => {
  const scale = Math.min(1, SIDE / Math.max(width, height));
  return createImageBitmap(file, { resizeWidth: Math.max(1, Math.round(width * scale)), resizeQuality: 'medium' });
});

export function Picture({ image: { open, name }, className }: { readonly image: ListedImage; readonly className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const missing = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const show = (picture: ImageBitmap | null) => {
      if (!canvas.current || !missing.current) return;
      canvas.current.hidden = !picture;
      missing.current.hidden = picture !== null;
      if (!picture) return;
      canvas.current.width = picture.width;
      canvas.current.height = picture.height;
      canvas.current.getContext('2d')?.drawImage(picture, 0, 0);
    };
    const kept = pictures.kept(open);
    if (kept === undefined) return pictures.ask(open, show);
    show(kept);
    return undefined;
  }, [open]);
  return (
    <div aria-hidden="true" className={classNames('flex items-center justify-center overflow-hidden rounded-lg border bg-muted', className)}>
      <canvas ref={canvas} hidden className="max-h-full max-w-full" />
      <span ref={missing} hidden className="text-sm font-semibold text-muted-foreground">
        {/\.([a-z0-9]{1,5})$/i.exec(name)?.[1]?.toUpperCase() ?? '?'}
      </span>
    </div>
  );
}
