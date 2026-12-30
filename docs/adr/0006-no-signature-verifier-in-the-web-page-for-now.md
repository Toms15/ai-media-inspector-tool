# The web page does not verify C2PA signatures for now, although the official SDK could

Status: proposed (evaluation of #14, 2026-12-30)

The page says "not verified" of every C2PA signature. We tried the official SDK (`@contentauth/c2pa-web` 0.17.5, c2pa-rs 0.92.9 in WebAssembly) as an optional Signature verifier, on the branch `prototype/c2pa-web`, which is never merged. It works, and we wait: what it needs around it costs more than it would tell people today.

**What works.** On 252 images, damaged ones included, it gave the same Signature state and the same failure codes as `c2patool` 0.29.1, with four trust settings, in Chromium, Firefox and WebKit. It makes no request with its fetches off, and none with them on either while the page keeps `connect-src 'none'`. After loading, a small image takes about 3 ms.

**What it costs.**

- *Weight.* 9.3 MB, 3.4 MB compressed, against 0.24 MB for the whole page today.
- *The promise.* The page says that once loaded it makes no network requests. Loaded on demand, the SDK makes one, to our own site, so the sentence would have to change. Loaded with the page it stays true, and everybody downloads 3.4 MB or more, also those with no C2PA image.
- *The policy.* Every way needs `'wasm-unsafe-eval'` in `script-src`. The SDK as documented also needs `worker-src blob:` and a Trusted Types policy named `default`. Its lower-level package needs neither, but runs in the page, where a file that never ends cannot be stopped.
- *Trust.* Without a list of trusted signers no signature is ever `valid`. The C2PA list (CC BY 4.0, 49 kB, 35 kB more for time stamps) went from 17 to 38 authorities in 2026 and asks to be renewed within three months. We would have to ship it and release at least that often. When it is old, a new signer shows as "issuer not verified", which is only unhelpful, but one removed from the list still shows as `valid`, which is wrong. Without the network, a revoked certificate goes unnoticed too, unless the file itself says so.

**Why wait.** The tool looks for declarations of AI. A verifier adds none: it can only confirm one, or lower it to `review` when the file was changed after signing. That is worth having, but in the command first, where a person chooses to install the verifier and nobody else pays for it. The page and the command should also give the same result for the same file.

## What would change the answer

- People ask for it, or use it in the command once #11 is there.
- The renewal of the trust list has an owner and is automatic up to the pull request, and we can release at least every three months.
- We can try signatures that chain to the official list. None of the 252 images has one, and the C2PA's folder of test files for it is still empty.

If it is taken up again, start from the binary inside a script of ours, loaded only when a person asks to check signatures, with `connect-src 'none'` kept. A worker must come from a `blob:` address: one loaded from a file does not inherit the page's policy, and in the prototype it reached outside. The texts must say the date of the list, and that a valid signature tells who signed the file and that it has not changed since, not that its content is true.

## Consequences

- Nothing changes on the page, in the core or in the command.
- #11 goes ahead as planned, with `c2patool`: the answers are the same, so nothing done there is lost here. It meets the question of the trust list first, since without one it can never say `valid`. The corpus cannot test it: its C2PA stores are made for reading and neither verifier accepts one.

## Considered options

- **Adopt it now.** The best case: people without a terminal would learn that a file was altered after signing, which nothing else here tells them, with the C2PA's own code, no upload, and one word more in the policy. It is the right choice if that need is real, and we have no sign of it yet.
- **Never.** The cost is in the upkeep, not in the technology, and both can change.
- **A verifier of our own:** cryptography and certificates are not something to write again.
