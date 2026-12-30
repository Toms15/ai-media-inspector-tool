# Throwaway prototype for #14: the official C2PA SDK in a page with our policy

Never merged. The decision is in `docs/adr/0006-no-signature-verifier-in-the-web-page-for-now.md`, the numbers in its pull request. `index.html` gets the policy of `packages/web/index.html`, with the loosenings a script asks for.

```sh
npm install --workspaces=false
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 30 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost"
node prepare.js                       # build
node csp.js <signed image>            # which lines of the policy each way needs
node network.js <image>...            # requests, seen by a proxy that refuses them
node perf.js <small> <2 MB> <10 MB> <40 MB>
node trust.js <out> official=<C2PA pem>,<TSA pem>
node compare.js <c2patool> <out> <image folder>...
node fuzz.js <signed image>...
```

`BROWSERS=chromium` limits a run to one browser. macOS only (`sandbox-exec`, `ps`). `offline-settings.json` is the plugin's own file for `c2patool`. No image or trust list is kept here.

`compare.js` found 46 differences at first, all from one mistake of ours: the SDK drops, without a word, a `trust.anchors` already in the form `c2patool` reads. Each side now gets the settings in its own form.
