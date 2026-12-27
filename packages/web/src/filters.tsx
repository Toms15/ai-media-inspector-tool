import { useId, type ReactNode } from 'react';
import type { DetectedStatus } from '@ai-media-inspector/core';
import {
  combinationOf,
  DETECTED_STATUSES,
  isC2paOnline,
  PROVENANCE_COMBINATIONS,
  type Counts,
  type ProvenanceCombination,
  type Texts,
} from '@ai-media-inspector/report';
import { useTexts } from './language.ts';
import type { ScannedImage } from './scan.ts';
import { StatusLabel } from './status-label.tsx';
import { RadioGroup, RadioGroupItem } from './ui/radio-group.tsx';

/** What the images can be filtered by beside the status. Those with C2PA only online are a part of those with C2PA. */
type ProvenanceChoice = ProvenanceCombination | 'c2pa_online';

/** The status and the provenance whose images are listed; null for any. */
export interface Filters {
  readonly status: DetectedStatus | null;
  readonly provenance: ProvenanceChoice | null;
}

export const NO_FILTERS: Filters = { status: null, provenance: null };

/** Whether both filters let an image through. */
export function isChosen({ status, provenance }: Filters, { result }: ScannedImage): boolean {
  if (status !== null && result.status !== status) return false;
  if (provenance === null) return true;
  return provenance === 'c2pa_online' ? isC2paOnline(result) : combinationOf(result) === provenance;
}

export function provenanceName(texts: Texts, provenance: ProvenanceChoice): string {
  return provenance === 'c2pa_online' ? texts.page.onlineOnly : texts.provenanceCounts.combinations[provenance];
}

interface FilterProps {
  readonly counts: Counts;
  readonly total: number;
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
  /** There is nothing to filter until the Scan ends. */
  readonly isDisabled: boolean;
  /** The id of the title. */
  readonly labelledBy: string;
}

export function StatusFilter({ counts, total, filters, onChange, isDisabled, labelledBy }: FilterProps) {
  return (
    <Options
      labelledBy={labelledBy}
      value={filters.status}
      onChange={(status) => onChange({ ...filters, status })}
      isDisabled={isDisabled}
      total={total}
      options={DETECTED_STATUSES.map((value) => ({
        value,
        name: <StatusLabel status={value} />,
        images: counts.statuses[value],
      }))}
    />
  );
}

export function ProvenanceFilter({ counts, total, filters, onChange, isDisabled, labelledBy }: FilterProps) {
  const texts = useTexts();
  const meaning = useId();
  const { c2paOnline } = counts;
  const values: ProvenanceChoice[] = [...PROVENANCE_COMBINATIONS];
  if (c2paOnline > 0) values.push('c2pa_online');
  return (
    <>
      <Options
        labelledBy={labelledBy}
        describedBy={meaning}
        value={filters.provenance}
        onChange={(provenance) => onChange({ ...filters, provenance })}
        isDisabled={isDisabled}
        total={total}
        options={values.map((value) => ({
          value,
          name: provenanceName(texts, value),
          images: value === 'c2pa_online' ? c2paOnline : counts.provenance[value],
        }))}
      />
      <p id={meaning} className="mt-2 text-xs text-muted-foreground">
        {texts.provenanceCounts.meaning}
      </p>
      {c2paOnline > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">{texts.provenanceCounts.online(texts.number(c2paOnline))}</p>
      )}
    </>
  );
}

interface OptionsProps<Value extends string> {
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly value: Value | null;
  readonly onChange: (value: Value | null) => void;
  readonly isDisabled: boolean;
  readonly total: number;
  readonly options: readonly { readonly value: Value; readonly name: ReactNode; readonly images: number }[];
}

/** The choices of a filter, each with its count: all the images, whose value is null, then one per value. */
function Options<Value extends string>(props: OptionsProps<Value>) {
  const { labelledBy, describedBy, value, onChange, isDisabled, total, options } = props;
  const { number, page } = useTexts();
  return (
    <RadioGroup<Value | typeof ALL>
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      value={value ?? ALL}
      onValueChange={(chosen) => onChange(chosen === ALL ? null : chosen)}
      disabled={isDisabled}
      className="grid gap-px sm:max-lg:grid-cols-2 sm:max-lg:gap-x-4"
    >
      {[{ value: ALL, name: page.allImages, images: total }, ...options].map(({ value, name, images }) => (
        <label
          key={value}
          className="-mx-2 flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1 text-sm not-has-data-disabled:cursor-pointer not-has-data-disabled:hover:bg-muted has-data-checked:bg-muted has-data-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-ring lg:min-h-8"
        >
          <RadioGroupItem value={value} />
          {name}
          <span className="ml-auto pl-2 tabular-nums">{number(images)}</span>
        </label>
      ))}
    </RadioGroup>
  );
}

/** Stands for null, which a radio button cannot have as its value. */
const ALL = 'all';
