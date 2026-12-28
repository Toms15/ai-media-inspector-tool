# PROTOTYPE: the menu and the section for Marker writing

Throwaway, never merged. `npm run prototype` builds the page and serves it at http://localhost:4195/. `?variant=A|B|C`, the floating bar, or `←` `→` outside text fields change variant. The Scan and the declaration stay; the filters of a Report do not, because each variant draws it anew.

**The question:** what should the menu and the new section for Marker writing look like?

Decided before (owner, 2026-12-28) and the same in all three: three entries always in sight, each with an address (`#scan`, `#declare`, `#how`); the version beside the title; one image at a time, without a Scan; changing section loses nothing; "IA già dichiarata" in the Report.

| | Menu | Declaring | For | Against |
| --- | --- | --- | --- | --- |
| **A** | Tabs under the title | One column: image, form, copy | The same on a phone and on a wide screen, and the shortest to use | The picture is only a small thumbnail; on a phone the language goes to the foot of the page |
| **B** | In the header's row; under it below 1024 px | The image, large, beside the form | You see well which image you are declaring; the lowest header on a wide screen | On a phone the picture and the name push the form down, and the title of the section comes after them |
| **C** | A side column; a fixed bar at the bottom below 1024 px | Three steps, with a look back before the copy | The menu stays in sight while a long Report scrolls | One more click for two fields; the column takes 13 rem from the Report, the bar 53 px from a phone |

**Recommendation: A**, with B's one-button language switch (`EN`), so that on a phone the language stays in the header. The form has two fields: steps make it longer without making it clearer, and a large picture is worth less than having everything in one view on a phone. If telling images apart turns out to matter, a larger thumbnail in A's card is enough.

## Found on the way

- `isMarkable` is not enough to decide whether to show the form: it lets through files that `mark` always refuses, such as those with C2PA that does not declare AI. Here `mark` is tried with both origins as soon as the image is chosen, without saving anything. The form in the details of the Report still finds out only on submit.
- Back can leave the Report with the details of an image open over the page. Here they close. The real page needs a decision.
- `declare.downloading` ends with "Non compare in questo Report", which means nothing without a Report: the section needs its own sentence.
- In A and B the menu scrolls away with a long Report. Each section goes back to where it was scrolled.
- Nothing outside "Analizza" says that a Scan is running or has ended, and its live region is hidden with its section. Still open.
- A dropped folder is refused even when it holds one image, but only after it has been listed.
- Dropping another single image replaces the one shown and clears the form.

## What is not the real thing

The Scan, the Report, the thumbnails, the texts and the marking are the page's own. `MarkForm` is not reused, because its layout is fixed: the fields are copies of its own. B's large picture has a second `Thumbnails`, while ADR 0004 wants one for each page. New texts are in `words.ts`. The CSP and `page.css` are untouched. Checked by hand and by a script in Chromium only.
