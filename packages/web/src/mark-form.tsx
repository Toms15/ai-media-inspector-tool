import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { isAiSystemName, type Declaration, type MarkOutcome, type Refused } from '@imprinta/core';
import { downloadedCopyName, printable } from '@imprinta/report';
import { download } from './download.ts';
import { FileText } from './image-details.tsx';
import { useTexts } from './language.ts';
import { markImage, refusalOf } from './mark-image.ts';
import type { ScannedImage } from './scan.ts';
import { Button } from './ui/button.tsx';
import { DownloadIcon } from './ui/icons.tsx';

const ORIGINS: readonly Declaration['origin'][] = ['generated', 'edited'];

/**
 * Marker writing for one image: the form, or why it cannot be marked whatever is
 * declared. It looks when it is first shown, and not during the Scan, which
 * would read every image twice. Another image needs another `key`.
 */
export function MarkSection({ image }: { readonly image: ScannedImage }) {
  const { page } = useTexts();
  const id = useId();
  const [refusal, setRefusal] = useState<Refused | 'looking' | null>('looking');
  useEffect(() => {
    let isShown = true;
    void refusalOf(image).then((found) => isShown && setRefusal(found));
    return () => {
      isShown = false;
    };
  }, [image]);

  const isLooking = refusal === 'looking';
  return (
    <section aria-labelledby={id} aria-busy={isLooking} className="mt-5 border-t pt-4">
      <h3 id={id} className="font-semibold">
        {page.declare.title}
      </h3>
      {refusal === null || isLooking ? (
        // Its place is kept while it looks, so that nothing moves when the form comes. Hidden, it takes no focus.
        <div className={isLooking ? 'invisible' : undefined}>
          <MarkForm image={image} />
        </div>
      ) : (
        <div className="mt-1">
          <Refusal heading={page.declare.cannot} refused={refusal} />
        </div>
      )}
    </section>
  );
}

/** A person declares the origin of one image and downloads its Marked copy. The rules are the core's. */
function MarkForm({ image }: { readonly image: ScannedImage }) {
  const texts = useTexts();
  const { declare } = texts.page;
  const id = useId();
  const firstOrigin = useRef<HTMLInputElement>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLDivElement>(null);

  const [origin, setOrigin] = useState<Declaration['origin'] | null>(null);
  const [aiSystem, setAiSystem] = useState('');
  const [isOriginMissing, setIsOriginMissing] = useState(false);
  const [isNameWrong, setIsNameWrong] = useState(false);
  const [state, setState] = useState<MarkOutcome | 'working' | null>(null);

  // A result that comes once the details are closed, or show another image, is dropped.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  // It can be below what the dialog shows.
  useEffect(() => {
    if (state !== null) status.current?.scrollIntoView({ block: 'nearest' });
  }, [state]);

  const onSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (state === 'working') return;
    const isWrong = aiSystem !== '' && !isAiSystemName(aiSystem);
    setIsOriginMissing(origin === null);
    setIsNameWrong(isWrong);
    if (origin === null || isWrong) {
      setState(null);
      (origin === null ? firstOrigin : nameBox).current?.focus();
      return;
    }

    setState('working');
    const outcome = await markImage(image, { origin, aiSystem: aiSystem === '' ? null : aiSystem });
    if (!isShown.current) return;
    if (outcome.outcome === 'marked') download(outcome.file, copy);
    setState(outcome);
  };

  const isWorking = state === 'working';
  const copy = downloadedCopyName(image.path.slice(image.path.lastIndexOf('/') + 1));
  return (
    <>
      <p className="mt-1 text-muted-foreground">{declare.lead}</p>
      <form noValidate onSubmit={onSubmit} className="mt-4 grid justify-items-start gap-4">
        <fieldset
          role="radiogroup"
          aria-labelledby={`${id}legend`}
          aria-required="true"
          aria-invalid={isOriginMissing}
          aria-describedby={isOriginMissing ? `${id}origin` : undefined}
        >
          <legend id={`${id}legend`} className="font-medium">{declare.origin}</legend>
          <div className="mt-1 flex flex-wrap gap-x-6">
            {ORIGINS.map((value, index) => (
              <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2">
                <input
                  ref={index === 0 ? firstOrigin : undefined}
                  type="radio"
                  name={`${id}origin`}
                  checked={origin === value}
                  aria-disabled={isWorking}
                  aria-describedby={isOriginMissing ? `${id}origin` : undefined}
                  onChange={() => {
                    if (isWorking) return;
                    setOrigin(value);
                    setIsOriginMissing(false);
                    setState(null);
                  }}
                  className="size-4 cursor-pointer accent-primary"
                />
                {texts.statuses[value]}
              </label>
            ))}
          </div>
          {isOriginMissing && <FieldError id={`${id}origin`} text={declare.originNeeded} />}
        </fieldset>

        <div className="w-full sm:max-w-sm">
          <label htmlFor={`${id}name`} className="font-medium">
            {declare.aiSystem}
          </label>
          <input
            ref={nameBox}
            id={`${id}name`}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={aiSystem}
            readOnly={isWorking}
            aria-invalid={isNameWrong}
            aria-describedby={isNameWrong ? `${id}nameError` : undefined}
            onChange={({ target }) => {
              setAiSystem(target.value);
              setIsNameWrong(false);
              setState(null);
            }}
            className="mt-1 block h-8 w-full rounded-lg border border-input bg-background px-3 aria-invalid:border-error"
          />
          {isNameWrong && <FieldError id={`${id}nameError`} text={declare.badAiSystem} />}
        </div>

        <Button type="submit" aria-disabled={isWorking}>
          <DownloadIcon />
          {declare.submit}
        </Button>
      </form>
      {/* Always there, so that what comes of it is announced. */}
      <div ref={status} role="status" className="mt-3 min-h-5 scroll-mb-4">
        {isWorking ? <p>{declare.working}</p> : state && <Outcome outcome={state} copy={copy} />}
      </div>
    </>
  );
}

function FieldError({ id, text }: { readonly id: string; readonly text: string }) {
  return (
    <p id={id} className="mt-1 font-medium text-error">
      {text}
    </p>
  );
}

function Outcome({ outcome, copy }: { readonly outcome: MarkOutcome; readonly copy: string }) {
  const { marking, page } = useTexts();
  if (outcome.outcome === 'unchanged') return <p>{marking.nothingToWrite}</p>;
  if (outcome.outcome === 'marked') {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1 wrap-anywhere">
        <p className="font-semibold">{marking.copy('')}</p>
        <FileText text={printable(copy)} isAddress={false} />
        <p>{page.declare.downloading}</p>
      </div>
    );
  }
  return <Refusal heading={marking.outcomes.refused} refused={outcome} />;
}

interface RefusalProps {
  readonly heading: string;
  readonly refused: Refused;
}

function Refusal({ heading, refused: { reason, existing } }: RefusalProps) {
  const { marking } = useTexts();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1 wrap-anywhere">
      <p className="font-semibold">{heading}</p>
      <p>{marking.refusals[reason]('')}</p>
      {existing !== null && <FileText text={printable(existing)} isAddress={false} />}
    </div>
  );
}
