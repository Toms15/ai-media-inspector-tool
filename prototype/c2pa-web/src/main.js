// Throwaway. Four ways to load the SDK, driven from run.js through `window.proto`.
const params = new URLSearchParams(location.search);

// Only when asked: the SDK gives `new Worker` a plain string, so only a policy named "default" can let it through.
if (params.has('tt')) {
  try {
    trustedTypes.createPolicy('default', {
      createScriptURL: (url) => (url.startsWith('blob:') || url === new URL('c2pa_worker.js', location.href).href ? url : null),
    });
  } catch (error) {
    console.error('policy refused', error.message);
  }
}

document.body.append(Object.assign(document.createElement('input'), { type: 'file', multiple: true }));
const violations = [];
document.addEventListener('securitypolicyviolation', (e) => violations.push(`${e.effectiveDirective} ${e.blockedURI}`));

let read;

const load = {
  // The .wasm loaded on demand from our own site: the SDK's recommended way.
  async fetch() {
    const [sdk, { default: wasmSrc }] = await Promise.all([
      import('@contentauth/c2pa-web'),
      import('@contentauth/c2pa-web/resources/c2pa.wasm?url'),
    ]);
    return withSdk(sdk, { wasmSrc: new URL(wasmSrc, location.href).href });
  },
  // As above, with the worker as a file of ours instead of a blob: address.
  async hosted() {
    const [sdk, { default: wasmSrc }] = await Promise.all([
      import('@contentauth/c2pa-web'),
      import('@contentauth/c2pa-web/resources/c2pa.wasm?url'),
    ]);
    return withSdk(sdk, { wasmSrc: new URL(wasmSrc, location.href).href, workerSrc: new URL('c2pa_worker.js', location.href) });
  },
  // The binary as base64 in a script, itself loaded on demand.
  async inline() {
    return withSdk(await import('@contentauth/c2pa-web/inline'), {});
  },
  // The lower-level package, in the page itself, without a worker.
  async direct() {
    const [wasm, { default: base64 }] = await Promise.all([
      import('@contentauth/c2pa-wasm'),
      import('./wasm-base64.js'),
    ]);
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    await wasm.default({ module_or_path: await WebAssembly.compile(bytes) });
    return async (blob, settings) => {
      const reader = await wasm.WasmReader.fromBytes(blob.type, new Uint8Array(await blob.arrayBuffer()), JSON.stringify(settings));
      const report = JSON.parse(reader.json());
      reader.free();
      return report;
    };
  },
};

async function withSdk({ createC2pa, Reader, Context }, config) {
  const c2pa = await createC2pa(config);
  const contexts = new Map();
  return async (blob, settings) => {
    const key = JSON.stringify(settings);
    if (!contexts.has(key)) contexts.set(key, new Context(settings));
    const reader = await Reader.fromBlob(c2pa, blob.type, blob, contexts.get(key));
    if (!reader) return null;
    const report = await reader.json();
    await reader.free();
    return report;
  };
}

window.proto = {
  /** The file at that place in the page's own picker, as a person would choose it. */
  async checkPicked(index, settings) {
    const from = performance.now();
    const report = await read(document.querySelector('input').files[index], settings);
    return { ms: performance.now() - from, state: report?.validation_state };
  },
  violations,
  async start(mode) {
    const from = performance.now();
    read = await load[mode]();
    return performance.now() - from;
  },
  /** Files come from the page's own test server through the driver, as base64, so that connect-src stays as it is. */
  async check(base64, type, settings) {
    const blob = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type });
    const from = performance.now();
    try {
      const report = await read(blob, settings);
      return { ms: performance.now() - from, report };
    } catch (error) {
      return { ms: performance.now() - from, error: String(error?.message ?? error).slice(0, 300) };
    }
  },
};
