// The Signature state by the plugin's rules (its ADR 0005 and 0015), from either report.
const tolerated = (code) => code === 'signingCredential.untrusted' || code.startsWith('cawg.x509.') || code.startsWith('cawg.identity.');
const codes = (list) => (list ?? []).map((entry) => entry.code);

export function stateOf(report) {
  const active = report?.validation_results?.activeManifest;
  if (!active) return { state: 'not_verified', failures: [] };
  const success = codes(active.success);
  const failure = codes(active.failure);
  const intact = success.includes('claimSignature.validated') && success.includes('claimSignature.insideValidity');
  const state = !intact || failure.some((c) => !tolerated(c)) ? 'invalid'
    : success.includes('signingCredential.trusted') && failure.length === 0 ? 'valid' : 'untrusted';
  const ingredients = (report.validation_results.ingredientDeltas ?? []).flatMap((d) => codes(d.validationDeltas?.failure)).filter((c) => !tolerated(c));
  return { state: state !== 'invalid' && ingredients.length ? `${state}+ingredient_failure` : state, failures: [...failure, ...ingredients].sort() };
}
