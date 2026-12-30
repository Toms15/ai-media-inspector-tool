# The web page does not verify C2PA signatures for now, although the official SDK could

Status: accepted (decision of the owner, #14, 2026-12-30)

The page says "not verified" of every C2PA signature. We tried the official SDK (`@contentauth/c2pa-web` 0.17.5, c2pa-rs 0.92.9 in WebAssembly) as an optional Signature verifier, on the branch `prototype/c2pa-web`, which is never merged. It works, and we wait.

**What works.** On the 47 images whose signature could be checked, some of them damaged, it gave the same Signature state and the same failure codes as `c2patool` 0.29.1, with four trust settings, in Chromium, Firefox and WebKit. On 206 more, with no C2PA or with one that cannot be checked, both gave no state. It makes no request with its fetches off, and none with them on either while the page keeps `connect-src 'none'`. After loading, a small image takes about 3 ms.

**What it costs.**

- *Weight.* 9.3 MB, 3.4 MB compressed, against 0.24 MB for the whole page today. Inside a script of ours, the form suggested below, it is 12.4 MB, 4.7 MB compressed. A smaller build of the SDK, only for reading, was not tried and could lower the weight.
- *The promise.* The page says that once loaded it makes no network requests. Loaded on demand, the SDK makes one, to our own site, so the sentence would have to change. Loaded with the page it stays true, and everybody downloads 3.4 MB or more, also those with no C2PA image.
- *The policy.* Every way needs `'wasm-unsafe-eval'` in `script-src`. The SDK as documented also needs `worker-src blob:` and a Trusted Types policy named `default`. Its lower-level package needs neither, but runs in the page, where a file that never ends cannot be stopped.
- *Trust.* Without a list of trusted signers no signature is ever `valid`: a sound one is `untrusted`, shown as "Valid, issuer not verified", as in the plugin, which has no list. The C2PA list (CC BY 4.0, 49 kB, 35 kB more for time stamps) went from 17 to 38 certificates in 2026 and asks to be renewed within three months. To say `valid` we would have to ship it and release at least that often. When it is old, a new signer shows as "issuer not verified", which is only unhelpful, but a certificate removed from the list still gives `valid`, which is wrong: the C2PA removed two in November 2026. The list for time stamps counts too: if the authority is missing, an unchanged file whose certificate has expired is `invalid`. Without the network, a revoked certificate goes unnoticed too, unless the file itself says so.

**Why wait.** The tool looks for declarations of AI, and a verifier adds none. `valid` and `untrusted` leave the Detected status as it is; only `invalid`, or an ingredient failure, can lower it to `review`. `invalid` can mean that the file was changed after signing, but not always: an unchanged file has it too when its certificate has expired and no trusted time stamp says when it was signed. That is worth having, but in the command first, where a person chooses to install the verifier and nobody else pays for it. Once #11 is there, the command with a verifier and the page can give a different status for the same file. We accept that for now, and it is a reason to come back to the page.

## What would change the answer

- People ask for it, or use it in the command once #11 is there.
- To say `valid`: the renewal of the trust list has an owner and is automatic up to the pull request.
- To say `valid`: we can try signatures that chain to the official list. None of the images has one, and the C2PA's folder for them is still empty.

If it is taken up again, start without a trust list, from the binary inside a script of ours, with `connect-src 'none'` kept. A worker must come from a `blob:` address: one loaded from a file does not inherit the page's policy, and in the prototype it reached outside. The texts must say the date of the list, if there is one, and that a valid signature tells who signed the file and that it has not changed since, not that its content is true.

## Consequences

- Nothing changes on the page, in the core or in the command.
- #11 comes first, with `c2patool`: the answers are the same, so nothing done there is lost here. It can start without a trust list, as the plugin does, and then never says `valid`. It has to decide how to explain an `invalid` that comes from an expired certificate. The corpus tests the rules with an assumed Signature state, but not the verifier itself: its C2PA stores are made for reading and neither verifier accepts one.

## Considered options

- **Adopt it now.** The best case: people without a terminal get a check of the signature, with the C2PA's own code, no upload, and three changes to the policy, with `connect-src 'none'` kept. It is right if that need is real, and we have no sign of it yet.
- **Adopt it without a trust list, loaded only when a person asks.** There is no list to renew, and it still finds the `invalid` signatures, the main thing that changes a status. It still costs the download, a looser policy, a new sentence about requests, the licences of the libraries in the binary and the updates of the SDK. It must also tell "changed" from "certificate expired", which `invalid` alone does not.
- **Never.** The cost is in the upkeep, not in the technology, and both can change.
- **A verifier of our own:** cryptography and certificates are not something to write again.
