import type { DetectionResult } from '@ai-media-inspector/core';
import { imageDetails, printable, type DetailRow } from '@ai-media-inspector/report';
import { useTexts } from './language.ts';
import { classNames } from './ui/class-names.ts';

interface ImageDetailsProps {
  readonly path: string;
  readonly result: DetectionResult;
}

/** Why an image has its status: the same rows, groups and order as the command. */
export function ImageDetails({ path, result }: ImageDetailsProps) {
  const texts = useTexts();
  const { rows, groups } = imageDetails(texts, result);
  const file: DetailRow = { label: texts.details.labels.file, text: printable(path), source: 'file', explanations: [] };
  return (
    <>
      <Rows rows={[file, ...rows]} />
      {groups.map(({ title, signals }) => (
        <section key={title} className="mt-5 border-t pt-4">
          <h3 className="font-semibold">{title}</h3>
          {signals.map(({ kind, meaning, rows }, index) => (
            // Two Signals can be equal in everything, and their order never changes.
            <div key={index} className="mt-4">
              <h4 className="font-medium">{kind}</h4>
              {meaning !== null && <p className="text-muted-foreground">{meaning}</p>}
              <Rows rows={rows} />
            </div>
          ))}
        </section>
      ))}
      <p className="mt-5 border-t pt-4 text-muted-foreground">{texts.rulesVersion(result.rules_version)}</p>
    </>
  );
}

function Rows({ rows }: { readonly rows: readonly DetailRow[] }) {
  return (
    <dl>
      {rows.map(({ label, text, source, explanations }) => (
        <div key={label} className="py-1.5 sm:grid sm:grid-cols-[13rem_1fr] sm:gap-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 wrap-anywhere">
            {source === 'tool' ? <p>{text}</p> : <FileText text={text} isAddress={source === 'address'} />}
            {explanations.map((explanation) => (
              <p key={explanation} className="mt-0.5 text-muted-foreground">
                {explanation}
              </p>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Text of the file, framed so that nobody takes it for ours, and isolated, as a
 * file name is in the list. An address is never a link: one click selects all of
 * it, to copy it.
 */
function FileText({ text, isAddress }: { readonly text: string; readonly isAddress: boolean }) {
  return (
    <code
      dir="auto"
      translate="no"
      className={classNames(
        'block w-fit max-w-full rounded-sm border border-input px-1.5 py-0.5 text-xs/5 whitespace-pre-wrap',
        isAddress && 'select-all',
      )}
    >
      {text}
    </code>
  );
}
