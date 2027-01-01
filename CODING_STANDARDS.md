# Coding standards

Read by the **reviewer** of every PR. Mechanical rules live in the TypeScript configuration and the test suite; this file holds the judgement calls those checks cannot make. Vocabulary follows `GLOSSARY.md`. Anything that breaks a rule is a **BLOCKER** unless noted otherwise.

## Test budget

The suite must stay fast. CI runs on pull requests only, skips documentation-only changes, and has one job without a matrix. Checks that do not depend on each other run side by side, never one after the other and never twice.

A good test checks behaviour from the outside and survives a rewrite of the inside. There are four seams; put each test at the cheapest one that can see the behaviour:

| Seam | Runs | For |
| --- | --- | --- |
| The core's public interface | Vitest, bytes in and Detection result out | Most tests. Reading: every case of the shared corpus. Hostile input and limits the corpus does not cover: bytes generated in the test. Marker writing: the written file read back by the detector |
| The `imprinta` command | Vitest, the command run on a temporary folder | Output, JSON, CSV, exit codes, language, hidden files and symlinks. Also covers the module shared with the page |
| The page's built HTML | Vitest, the page built once in memory | What the page serves before its code runs: text, headings, title, description, addresses, link previews |
| The web page | Playwright, Chromium | Only what needs a browser. One test per user flow, not per variation |

- **What only the page uses of `packages/report`** is tested in Vitest through that package's public interface, without a browser.
- **No tests of inner modules** such as a parser: reach them through a seam.
- **No meta-tests.** Don't test the tooling, the workflows, the configuration, the README or the build. A broken workflow fails CI.
- **Variations go down, not up.** Edge cases (corrupt lengths, encodings) belong to the core, never in a new browser test.
- **A missing detection rule goes into the plugin's corpus first**, then into both detectors; a test only here is not enough. Any change to the rules changes the corpus and its Rules version.
- **No binary fixtures here.** Images come from the corpus submodule or are generated in the test, a few hundred bytes each.
- **No sleeps or retries** to make a test pass.
- A new CI job, matrix entry or Playwright spec file needs a reason in the PR description.

## TypeScript

- `strict` stays on. `any`, a non-null `!`, a type assertion or a `@ts-expect-error` needs a reason in a comment when the code does not make it obvious.
- ES modules with named exports, except where a tool's configuration file needs a default one. Relative imports carry the `.ts` extension, and only erasable syntax is used, so Node runs the source without a build.
- Fixed vocabularies (Detected statuses, Signal kinds, confidence) are union types, not bare strings. Results are `readonly`.
- A new dependency needs a reason in the PR description.

## Package boundaries

- `packages/core` uses web-standard APIs only and no image-metadata or C2PA library (ADR 0001). Its `tsconfig.json` enforces the first part: don't widen its `lib` or `types`, and don't work around it with a `/// <reference>`, an ambient declaration or a cast of `globalThis`.
- The core makes no network request, prints nothing and holds no user-facing text.
- `packages/report` holds the counts and texts the command and the page share, under the same `tsconfig.json` limits as the core.
- File access and the terminal belong to `packages/cli`, the DOM to `packages/web`.
- `packages/web` alone uses React, Tailwind 4 and shadcn/ui on Base UI, as build-time dependencies.
- The page is made of shadcn/ui's components, taken from its registry (style `base-nova`) into `packages/web/src/ui`: only the parts and variants in use, with Lucide's icons and the neutral theme. A component of our own is allowed only when shadcn/ui has no equivalent, when the CSP refuses it (the CSP is never loosened), or when WCAG 2.1 AA or a behaviour already agreed needs it. The reason goes in the PR, and a comment in the component says what differs from the registry.
- Code that ships never imports from `vendor/`: the submodule is for tests only. Its code is GPL, its corpus is MIT, and nothing from it is part of what we publish (ADR 0002).

## Reading image files

Image metadata is hostile input.

- Read by offset and length through a bounded reader; never load a whole image when its container can be walked.
- Check every length and offset against the bytes actually available before using it. A false length ends as the Detection result the plugin's rules prescribe, never as an exception that reaches the caller.
- Cap total metadata read, decompressed size and XML size, with the plugin's limits; the caps are constants.
- XML: no external entities, no DTD.
- Only the page's thumbnails hand a file to a decoder that is not ours, within the limits of ADR 0004, checked before decoding.
- Never request anything named in the metadata.
- Never keep a prompt or other free text from the file. Record only that it is present. Truncate every kept value to its documented maximum.

## Status semantics

- Nothing ever says "not AI". `no_marker` is "No marker found", and the texts around it say what that does not mean.
- A known generator name alone gives `review`, never `generated`.
- C2PA presence alone changes no status; the signature is "not verified" unless a verifier has validated it.
- Never claim AI Act compliance in the interface, the docs or the README.

## Output

- File names, errors and values read from a file are untrusted: replace control characters before the terminal, escape formulas in CSV, and show text in the page only as text, never as HTML (no `dangerouslySetInnerHTML`) or a link.
- JSON keys and values are stable and do not depend on the language.

## Web page and accessibility

- No network request after load; no analytics, external fonts or CDN.
- WCAG 2.1 AA: keyboard operable, visible focus, `aria-live` for progress and results, status never conveyed by colour alone.

## Texts

Every user-facing text exists in Italian and English in the typed catalogue, where a missing translation fails the typecheck. Statuses and warnings use the plugin's exact words.

## Clean room

Code, comments and assets are original, or ported from our own plugin: check the authorship of plugin code before porting it (ADR 0002). Flag anything that looks lifted from another metadata parser or C2PA library.
