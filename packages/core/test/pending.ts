/**
 * The corpus cases the detector does not pass yet, by name. The run fails when
 * one of them passes, so that it is taken off, and when any other case fails.
 */
export const PENDING: readonly string[] = [
  'png/property-count-cap',
  'png/property-damaged',
  'png/property-fields',
  'png/property-no-value',
  'png/property-repeated',
  'png/property-software-latin1',
  'png/property-source-type',
  'png/property-text-budget',
  'png/property-text-cap',
  'png/raw-profile-xmp',
  'png/software-blank-then-editor',
  'png/software-blank-then-known',
  'png/software-itxt-latin1',
  'png/software-latin1-long',
  'png/software-text-latin1',
  'png/software-ztxt-latin1',
];
