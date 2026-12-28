import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { DownloadIcon } from 'lucide-react';
import type { Refused } from '@imprinta/core';
import { DeclarationFields, useDeclarationForm } from './declaration-fields.tsx';
import { useTexts } from './language.ts';
import { refusalOf } from './mark-image.ts';
import { Outcome, Refusal } from './marking-outcome.tsx';
import type { ScannedImage } from './scan.ts';
import { Button } from './ui/button.tsx';
import { useMarking } from './use-marking.ts';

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
        <div className="mt-2">
          <Refusal heading={page.declare.cannot} refused={refusal} />
        </div>
      )}
    </section>
  );
}

/** A person declares the origin of one image and downloads its Marked copy. The rules are the core's. */
function MarkForm({ image }: { readonly image: ScannedImage }) {
  const { declare } = useTexts().page;
  const status = useRef<HTMLDivElement>(null);
  const form = useDeclarationForm();
  const { state, copy, start, clear } = useMarking(image);
  const isWorking = state === 'working';

  // It can be below what the dialog shows.
  useEffect(() => {
    if (state !== null) status.current?.scrollIntoView({ block: 'nearest' });
  }, [state]);

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (isWorking) return;
    const declaration = form.check();
    if (declaration) void start(declaration);
    else clear();
  };

  return (
    <>
      <p className="mt-1 text-muted-foreground">{declare.lead}</p>
      <form noValidate onSubmit={onSubmit} className="mt-4 grid justify-items-start gap-5">
        <DeclarationFields form={form} isLocked={isWorking} onChange={clear} />
        <Button type="submit" disabled={isWorking}>
          <DownloadIcon data-icon="inline-start" />
          {declare.submit}
        </Button>
      </form>
      {/* Always there, so that what comes of it is announced. */}
      <div ref={status} role="status" className="mt-3 min-h-5 scroll-mb-4">
        {isWorking ? <p>{declare.working}</p> : state && <Outcome outcome={state} copy={copy} downloading={declare.downloading} />}
      </div>
    </>
  );
}
