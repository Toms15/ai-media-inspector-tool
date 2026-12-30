import { hasMoreItems, type SignatureOutcome } from '@imprinta/core';
import type { SignatureCheck } from '@imprinta/report';

/*
 * What the JSON of c2patool says of a signature, by the plugin's rules (its ADRs
 * 0005 and 0015). It is untrusted input, and only its codes count, never its
 * messages: the state is that of the active manifest alone.
 */

export interface Checked {
  readonly outcome: SignatureOutcome;
  readonly check: Exclude<SignatureCheck, 'failed'>;
}

/** Most items in the JSON, the cap of the metadata too. */
const MAX_ITEMS = 65_536;
/** Most codes in a list, and most ingredients. With more the answer is not usable: one left out could change the state. */
const MAX_ENTRIES = 256;

/** Without both, the signature is not valid. */
const REQUIRED = ['claimSignature.validated', 'claimSignature.insideValidity'];

const EXPIRED = 'signingCredential.expired';
/** The time stamp that says when the file was signed is confirmed, so an expired certificate was so when it signed. */
const DATE_CONFIRMED = 'timeStamp.trusted';
/** What the picture, or the whole file, is compared by. */
const CONTENT_MATCHES = ['assertion.dataHash.match', 'assertion.bmffHash.match', 'assertion.boxesHash.match'];
/** Something in the file is not what was signed: the content or, for the last, a part of the Content Credentials. */
const CHANGES = [
  'assertion.dataHash.mismatch',
  'assertion.bmffHash.mismatch',
  'assertion.boxesHash.mismatch',
  'assertion.hashedURI.mismatch',
];

/** What c2patool found, or null when its answer is not usable. */
export function readReport(json: string): Checked | null {
  if (hasMoreItems(Buffer.from(json), MAX_ITEMS)) return null;
  let report: unknown;
  try {
    report = JSON.parse(json);
  } catch {
    return null;
  }

  const results = property(report, 'validation_results');
  const active = property(results, 'activeManifest');
  const success = codes(active, 'success');
  const failure = codes(active, 'failure');
  const deltas = property(results, 'ingredientDeltas') ?? [];
  if (!isMap(active) || !success || !failure || !Array.isArray(deltas) || deltas.length > MAX_ENTRIES) return null;

  let hasIngredientFailure = false;
  for (const delta of deltas) {
    const changes = property(delta, 'validationDeltas');
    const found = codes(changes, 'failure');
    if (!isMap(changes) || !found) return null;
    if (!found.every(isTolerated)) hasIngredientFailure = true;
  }

  const problems = failure.filter((code) => !isTolerated(code));
  if (problems.length > 0 || !REQUIRED.every((code) => success.includes(code))) {
    return { outcome: { signature_state: 'invalid', ingredient_failure: false }, check: invalidReason(success, problems) };
  }
  // Never `valid`, whatever it says: we give it no list of trusted signers.
  return { outcome: { signature_state: 'untrusted', ingredient_failure: hasIngredientFailure }, check: 'sound' };
}

/** Why a signature is invalid. A code we do not know never gives the mildest reason, an expired certificate. */
function invalidReason(success: readonly string[], problems: readonly string[]): 'changed' | 'expired' | 'other' {
  if (problems.some((code) => CHANGES.includes(code))) return 'changed';
  const isOnlyExpired =
    problems.length > 0 &&
    problems.every((code) => code === EXPIRED) &&
    success.some((code) => CONTENT_MATCHES.includes(code)) &&
    !success.includes(DATE_CONFIRMED);
  return isOnlyExpired ? 'expired' : 'other';
}

/** A failure that a sound signature can have: a signer on no list, and the identity of CAWG, which is not read here. */
function isTolerated(code: string): boolean {
  return code === 'signingCredential.untrusted' || code.startsWith('cawg.x509.') || code.startsWith('cawg.identity.');
}

/**
 * The codes in a list, none when it is not there. Null when it cannot be relied
 * on, as when a failure has no code. A success without one is skipped, which can
 * only make the state worse.
 */
function codes(statuses: unknown, kind: 'success' | 'failure'): string[] | null {
  const list = property(statuses, kind) ?? [];
  if (!Array.isArray(list) || list.length > MAX_ENTRIES) return null;
  const found = list.map((entry) => property(entry, 'code')).filter((code) => typeof code === 'string');
  return kind === 'failure' && found.length < list.length ? null : found;
}

function property(value: unknown, name: string): unknown {
  return isMap(value) && Object.hasOwn(value, name) ? value[name] : undefined;
}

function isMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
