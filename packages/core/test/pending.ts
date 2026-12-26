/**
 * The corpus cases the detector does not pass yet, by name. The run fails when
 * one of them passes, so that it is taken off, and when any other case fails.
 */
export const PENDING: readonly string[] = [
  'png/c2pa-ai-disclosure',
  'png/c2pa-known-claim-generator',
  'png/c2pa-openai-claim-generator',
  'png/c2pa-repeated-signals',
  'png/c2pa-software-agent-alone',
  'png/c2pa-software-agent-cut',
  'png/c2pa-software-agent-firefly-v1',
  'png/c2pa-software-agent-openai',
  'png/c2pa-software-agent-past-cap',
  'png/c2pa-watermark-ambiguous',
  'png/c2pa-watermark-damaged-beside',
  'png/c2pa-watermark-listed-named',
  'png/c2pa-watermark-no-text-alg-beside',
  'png/c2pa-watermark-past-cap',
  'png/c2pa-watermark-soft-binding-alone',
  'png/c2pa-watermark-trustmark',
  'png/c2pa-watermark-unbound',
  'png/c2pa-watermark-unlisted-cut',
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
];
