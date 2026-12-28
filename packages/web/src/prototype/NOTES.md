# PROTOTYPE: the menu and the section for Marker writing

Throwaway, never merged. `npm run prototype` builds the page and serves it at http://localhost:4195/, which opens M. `?variant=M|A|C`, the floating bar, or `←` `→` outside text fields change variant; B is out of the bar and opens only by its address. The Scan and the declaration stay; the filters of a Report do not, because each variant draws it anew.

**The question:** what should the menu and the new section for Marker writing look like?

Decided before (owner, 2026-12-28) and the same in all three: three entries always in sight, each with an address (`#scan`, `#declare`, `#how`); the version beside the title; one image at a time, without a Scan; changing section loses nothing; "IA già dichiarata" in the Report.

| | Menu | Declaring | For | Against |
| --- | --- | --- | --- | --- |
| **M** | A's tabs, in a header fixed at the top | C's three steps, in A's one column | The sections are always one click away; before the copy you read again what you declare | The header always takes 78 px; one more click than A |
| **A** | Tabs under the title | One column: image, form, copy | The same on a phone and on a wide screen, and the shortest to use | The picture is only a small thumbnail; on a phone the language goes to the foot of the page |
| **B** | In the header's row; under it below 1024 px | The image, large, beside the form | You see well which image you are declaring; the lowest header on a wide screen | On a phone the picture and the name push the form down, and the title of the section comes after them |
| **C** | A side column; a fixed bar at the bottom below 1024 px | Three steps, with a look back before the copy | The menu stays in sight while a long Report scrolls | One more click for two fields; the column takes 13 rem from the Report, the bar 53 px from a phone |

**The owner's choice (2026-12-28): M**, a mix of A's shell and C's steps, with a fixed header. B is out. A and C stay to compare. (The first recommendation was A as it is, because the form has only two fields.)

## M

**Header.** Title, version, language and tabs stay at the top on every width. It is opaque, under the dialogs, and `scroll-padding-top` follows its real height, so headings that are gone to and what takes the focus stop below it. The Report has no sticky parts of its own; that of the details is inside their dialog. The language is one button: `EN` in Italian, `IT` in English, named "English" and "Italiano" for screen readers. To its left there is an empty place of 32 px for the theme control (#120).

| Window | Header | Share of the height |
| --- | --- | --- |
| 1280 × 900 | 78 px | 9% |
| 375 × 812 | 78 px | 10% |
| 320 × 700 | 86 px: the version goes under the title | 12% |
| 812 × 375, a phone on its side | 78 px | 21% |
| 375 × 812, text at 200% | 259 px: title on two rows, tabs on two rows | 32% |

The last two are too much. **Proposal, not built:** fix the header only in windows at least 30rem high (`@media (min-height: 30rem)`). `rem` grows with the text of the browser, so one rule covers both cases (they are 23 and 25rem high), and a phone held upright keeps it fixed.

**What each step says.** The step that is open has its title in bold.

| State | 1 L'immagine | 2 La dichiarazione | 3 La copia |
| --- | --- | --- | --- |
| Nothing chosen | "Scegli un'immagine", and that it can be dropped | Title only | Title only |
| Reading | "Lettura dell'immagine…" | Title only | Title only |
| More files, or a folder, dropped | As it was; above the steps: "Una sola immagine alla volta…", until the next action | As it was | As it was |
| Image that can be marked | Thumbnail, name, present status and why, "Un'altra immagine" | The two origins, the AI system (optional), "Avanti" | Title only |
| "Avanti" with something missing or wrong | The same | The error under its field, which takes the focus | Title only |
| Image that cannot be marked | The same | "Questa immagine non si può marcare" and the reason | Title only |
| Image that already declares AI | The same, with that status | "Questa immagine dichiara già l'IA": there is nothing to add | Title only |
| Ready to make the copy | The same | What is declared, "Cambia" | That it is not checked and the original stays as it is, the name of the copy, "Scarica la copia marcata" |
| Refused only now, such as for another AI system already in the file | The same | The same | Under the button: "Non marcata" and the reason |
| Downloaded | Without its button | What was declared, without "Cambia" | "Copia marcata", its name, where to look for it, "Un'altra immagine", which clears everything |

**To be judged by the owner:**

- **A Scan in the background.** While it runs and another section is open, "Analizza" has a dot, read out as "scansione in corso". When it ends, a notice at the bottom says so, also to screen readers, with "Vedi il Report" and a button to close it. It stays until it is closed or the Report is opened. It is over the page, so it moves nothing, but it can cover what is under it.
- **Back closes the details of an image** and stays on the Report, at the same place. Closing them by their button leaves nothing in the history. It works in all the variants.

**Checked** at 320, 375 and 1280 px, on a phone on its side, and at 375 px with the browser's text at 200%: no sideways scrolling of the page anywhere. At 200% there are flaws in the Report itself, not touched here: some words come out of their boxes (the three numbers, the figures), and a row with a long name can be taller than the window, so that its start is under the header when the focus gets to it backwards.

## Found on the way

- `isMarkable` is not enough to decide whether to show the form: it lets through files that `mark` always refuses, such as those with C2PA that does not declare AI. Here `mark` is tried with both origins as soon as the image is chosen, without saving anything. The form in the details of the Report still finds out only on submit.
- `declare.downloading` ends with "Non compare in questo Report", which means nothing without a Report: the section needs its own sentence.
- In A the menu scrolls away with a long Report. Each section goes back to where it was scrolled.
- The live region of the Scan is hidden with its section: outside it, only M says that a Scan has ended.
- A dropped folder is refused even when it holds one image, but only after it has been listed.
- Dropping another single image replaces the one shown and clears the form.

## What is not the real thing

The entry of the history for the details is made from outside, by watching for the dialog; the real page would do it where it opens them. The Scan, the Report, the thumbnails, the texts and the marking are the page's own. `MarkForm` is not reused, because its layout is fixed: the fields are copies of its own. B's large picture has a second `Thumbnails`, while ADR 0004 wants one for each page. New texts are in `words.ts`. The CSP and `page.css` are untouched. Checked by hand and by a script in Chromium only.
