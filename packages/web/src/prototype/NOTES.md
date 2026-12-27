# PROTOTYPE: six ways of showing a Report

Throwaway, never merged. `npm run prototype`, then http://localhost:4190/, which opens F. Arrows (bar or keys) change variant and keep the Scan; "Carica dati di esempio" gives 63 images, "Carica 2.000 immagini" repeats them, "Carica molti strumenti IA" names all 22 tools the core knows. Firefox and Safari refuse port 4190 (reserved for another protocol): use another port for them. The sample pictures are drawn on a canvas, their metadata is real and goes through the real core.

**The question:** the page works as it is. Which other layouts, views and ways of organising the analysed data are worth having?

| | The bet | Few images | Thousands | Phone | Screen reader |
| --- | --- | --- | --- | --- | --- |
| **F Mix** | What to do first, the figures and the images a click away | Very good: up to 12, all open | Good: as short as with 63; a search instead of a table | Good: one column, but three screens long | Good: headings, buttons with their state, a dialog |
| **A Attuale** | A filtered table is enough | Good, dry | Good: 100 rows a page | Good | Best: a plain table, already tested |
| **B Galleria** | People know their images by sight | Best: quick to scan by eye | Weak: long scrolling, 60 at a time; needs the filters | Good, two columns | Weak: pictures add nothing, and many tiles to cross |
| **C Lista e dettaglio** | People go through the images one by one and want the reason at once | Very good | Good: search, arrows, only the rows in sight are drawn | Good: detail full screen, Back returns to the list | Fair: a listbox works, but the detail is elsewhere and has to be reached |
| **D Priorità** | People ask "what do I have to do?", not "what is in the table?" | Very good | Good at the top, as groups stay short; poor for finding one file | Best: one column by nature | Very good: headings, sentences, disclosures |
| **E Analisi** | With many files the questions are about folders and totals | Too much | Best: the folder sets the figures, a figure filters the table | Poor: long overview, only two columns left | Fair: every figure is a button with its number, but there are many |

All of them say that no marker is not "not AI". A and C say that the C2PA signature is not checked only in the detail of an image that has a manifest, B, D, E and F also in the page.

## F, "Mix": the owner's choice of parts

After trying A to E the owner asked for D's three numbers, E's overview made collapsible, D's groups made collapsible, and E's dialog on a click. What was left to decide:

- **What is open at first.** The overview is closed; its bar and the count of each status, in words, stay in sight. The three sections are always expanded, with plain headings; the three numbers only move to them (focus on the heading). Their groups open and close, and "Apri tutto / Chiudi tutto" act on the groups. At first only the first group of "Da guardare" is open; with 12 images or fewer, all are. A group shows 5 rows (6 when that is all), then 50 more at a time.
- **Height as it opens, with thumbnails:** at 1280, 2,121 px with 63 images and 2,105 with 2,000; with the overview open, 2,472. At 360: 3,413, 3,391 and 4,104. (D at 1280: 3,400 with 63.)
- **Overview, open:** the bar and its legend over the whole width, then the IPTC/C2PA matrix beside the AI tools; one column on a phone. All the tools are listed, each a filter, without an inner scroll: up to 7 in one column, more in two (on a phone without the bars, which only repeat the numbers). Tried with 0, 1, 6, 10 and 22: no "Mostra tutti" is needed.
- **The three numbers follow the filters, the overview does not.** The overview is where the filters are chosen, so it always describes the whole Report, and its title says so: "Dati di tutte le immagini (63)". The numbers and the groups say what is left and out of how many: "7 su 24". So two figures that differ never have the same name. Were the numbers to stay whole, "24" would stand above a list of 7.
- **Filters on** stay under the search, outside the overview, each with its own way to remove it. Sections and groups with no image left go away; the groups that remain open by themselves when 12 images or fewer are left. Another filter forgets what was opened by hand.
- **Folders and one file:** a search by name or folder ("archivio 07 collina"). No tree: folders are seen only in the rows.
- **Dialog:** previous and next go through the whole group, also past the rows shown, by buttons and `←` `→`. On closing, the focus goes to the row of the last image seen, which may not be the one it was opened from.
- **"Il resto"** says that nothing was found *in the metadata that was read*, and there that no marker is not "not AI". D's own words, "nothing to act on", read as an all-clear, and were untrue of files of an unsupported format.
- **Thumbnails** are always in the rows and never in the dialog. See "Thumbnails in F" below.

**Cost in the real page:** no change to the CSP, but the thumbnails need an ADR (below). The code is that of D's groups and of E's overview, plus F's own: the present filters, table and pages would go, so part of it is a swap. To test: each image in exactly one group; the numbers under a filter; the focus after closing, after "Mostra altre" and after removing a filter; the arrows in the dialog. The CSV still has every image, whatever the filters.

**Still open:**
- Without the table nothing can be sorted, and IPTC, C2PA and software are seen only in the dialog or in the CSV.
- On a phone the page is about 3,400 px long as it opens.
- "Da guardare" (15) and the status "Da verificare" (6) are close in words, and one holds the other. Another name for the section may help.
- Whether to link a folder's name in a row to the search for that folder.

## Thumbnails in F

`thumbnails.ts` and `Thumbnail` in `variant-f.tsx` do it as the real page should, checked with the page's **present CSP** (`img-src data:`, no `blob:`): `createImageBitmap(file, { resizeWidth })`, cropped to 128 × 96, drawn on a canvas. A row asks after 120 ms on screen and takes the request back when it leaves. A decode cannot be stopped: its result is kept for who scrolls back. The full bitmap is closed at once; 200 thumbnails are kept (48 kB each, some 10 MB) and closed when they go. Files the core calls unsupported, or could not read, are never decoded: the stand-in shows an icon and the extension.

**Formats,** in Playwright's Chromium, Firefox and WebKit on macOS (not Safari itself):

| | JPEG, PNG, WebP, AVIF | HEIC | EXIF orientation (JPEG, value 6) |
| --- | --- | --- | --- |
| Chromium | yes | no, stand-in | applied |
| Firefox | yes | no, stand-in | applied |
| WebKit | yes | yes | applied |

`resizeWidth` is the width after turning, in all three. Orientation in the other formats was not tried.

**Time and extra memory for one picture.** One run each on an M2 Pro with 16 GB; memory is the highest rise of all the browser's processes, sampled about every 60 ms, so it is rough and may miss a short peak. The three browsers did not all run alone.

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| 24 MP JPEG, 11 MB | 161 ms, +133 MB | 239 ms, +89 MB | 235 ms, +201 MB |
| 24 MP PNG, 44 MB | 182 ms, +133 MB | 411 ms, +129 MB | 403 ms, +224 MB |
| 24 MP WebP | 227 ms, +95 MB | 331 ms, +164 MB | 272 ms, +125 MB |
| 24 MP HEIC | refused | refused | 187 ms, +149 MB |
| 50 MP JPEG, 23 MB | 392 ms, +268 MB | 485 ms, +214 MB | 503 ms, +239 MB |
| 95 MP black PNG of 12 kB | 198 ms, +479 MB | 518 ms, +365 MB | 319 ms, +521 MB |
| 98 MP declared by a 10 kB JPEG that holds 0.24 | 308 ms, +497 MB | 571 ms, +367 MB | 65 ms, +677 MB |
| 3,600 MP declared by an 87 byte PNG, or 4,225 by a 10 kB JPEG | refused in 2 ms or less, no memory | same | same |

So a small file **can** cost half a gigabyte: `resizeWidth` makes the result small, not the decoding, and the size of the file says nothing. Only the declared dimensions do.

**Scrolling fast,** Chromium at 1280, all groups open, twice down and up. 2,000 images (413 rows drawn, small sample pictures): 3 decodes on the way, 95% of frames within 18 ms, the longest 22. 40 photos of 24 and 50 MP: 2 decodes on the way, 95% within 22 ms, the longest 40; from 426 to 727 MB at the peak, 522 soon after. Not measured in Firefox and WebKit, nor on a phone.

**Limits proposed** (those in the code):
- Dimensions read by us from the header, with bounded reads, **before** decoding; not found, no picture.
- At most 64 MP a picture, and 64 MP in all the pictures being decoded (some 260 MB). A 108 MP photo gets the stand-in. A phone may need less: to be tried on one.
- At most 3 decodes at once; at most 100 MB a file; no side over 10 times the other.
- No time limit is possible: a decode cannot be cancelled. A decoder that never ends holds one of the 3 places.

**What stays at risk**
- **The browser's decoders now touch hostile files,** which the page has never done. They are native code, with a history of exploited bugs (libwebp, CVE-2023-4863). The guard is the browser's sandbox and its updates. The CSP does not help, and neither does the canvas. A thumbnail is made by scrolling, without a click on that image.
- **The declared dimensions can lie.** An AVIF of 24 MP whose `ispe` says 100 × 100 passes our limit, and Chromium and WebKit decode it all the same (+54 and +45 MB; Firefox refuses it). For AVIF and HEIC the limit is a guard against accidents, not against an attacker, unless we also read the size in the AV1 or HEVC data. For PNG and JPEG the decoder uses the same header we read.
- `isobmffSize` here looks for the letters `ispe` in the first 256 kB: good enough for a prototype. The real one must walk the boxes, as the core does. Animated files were not tried.
- The page keeps the files for as long as the Report; today it lets go of them after the Scan.

**The ADR should say:** why pictures are worth a larger attack surface; that only formats the core supports and has read without error are decoded, never SVG; the limits above and that they are checked before decoding; that the CSP stays as it is, with no `blob:`; that pixels are only drawn, never read, kept or sent, and never weigh on the status; what is not covered (decoder bugs, false `ispe`); whether the owner wants a way to turn thumbnails off, which this design does not have.

**Meaning and screen readers.** The thumbnail is `aria-hidden`: the file name beside it says which image it is, and the page cannot describe a picture it has not looked at. Above the sections F says: "Le miniature servono solo a riconoscere le immagini. Lo stato viene dai metadati: lo strumento non guarda che cosa mostrano."

## Changed from the first brief, A to E

- **D** has one more group to look at, "Metadati letti solo in parte" (Content Credentials or text that could not be read): their status is `no_marker`, and in A they are lost among the others. An image that declares AI and also has Content Credentials online stays with those that declare AI: each image is in one group only.
- **E:** the folder changes what the figures are about, while the figures only filter the table. The matrix has "Non noto" and "C2PA solo online" under it, because they are in none of its four cells or are a part of them.
- **C** has a search by name or folder, which no other variant has.
- **B:** the arrows move among the images, so Tab does not cross them all.

## What it would cost in the real page

**Pictures (B, C, D; for F see "Thumbnails in F").** The largest cost, and a decision of its own.
- *Policy:* object URLs need `blob:` in `img-src`. It opens no way to the network, but it is a looser policy to explain. There may be no need: with the page's present CSP, Chromium refuses the `blob:` image but `createImageBitmap(file, { resizeWidth })`, to be drawn on a canvas, works (tried here). It does not take SVG. F does it this way.
- *Hostile files:* today only our bounded reader touches the bytes. A preview hands the file to the browser's image decoders, a much larger surface, for every image on screen. The browser's sandbox is the only guard. The rule "metadata is hostile input" would need an ADR on this.
- *Memory:* the browser decodes the whole image, about 4 bytes per pixel: some 96 MB for one of 24 megapixels, before it scales it. Here URLs exist only near the screen (20 at most with 2,000 images, none left afterwards), but a screen of large photos can still be slow. Measured for F, above. The page must also keep the files for as long as the Report.
- *Formats:* no HEIC in Chromium and Firefox, no TIFF, PSD or raw; damaged files fail too. The stand-in shows the extension. For folders of iPhone photos the gallery would be mostly stand-ins.
- *Meaning:* a picture beside a status can suggest that the tool looked at the pixels. It never does.

**Size,** of the minified code alone, gzipped, without texts: B 2.9 kB, C 3.0, D 3.3, E 5.0, shared pieces 2.6. The page is 152 kB today. No dependency.

**Tests:** B: object URLs revoked, stand-in, grid keys. C: listbox keys, history on a phone, windowed rows. D: each image in exactly one group (a pure function, cheap to test in `packages/report`); the texts need the most care, since advice is easily read as a guarantee. E: folder × figures × sorting, the most combinations of all.

**Code:** C, D, E and F need `iptcDeclaration`, `c2paDeclaration` and `groupSignals`, which `@imprinta/report` does not export.

**Not checked:** a real screen reader (the column above is a judgement from the markup), Safari itself, a real phone; A to E in Firefox and WebKit.

## Recommendation (given before F, on A to E)

**D as the first view, and C's list and detail as "all the images"**, in place of the present table. Two views, not five:

1. After a Scan, D: three numbers, what to look at with its advice, what declares AI by tool, the rest closed. It answers the question people come with, holds on a phone, and is also where the warnings read most naturally.
2. "Vedi tutte le immagini" opens C, with its search. From E take the **folder tree**, shown only when there is more than one folder, and the **proportional bar** above it as the status filter.
3. Leave out B as a view, and E's matrix: the counts by IPTC and C2PA serve few people, who have the CSV.
4. Do it first **without pictures**: D and C stand without them, and the CSP and the attack surface stay as they are. Then decide on pictures alone, starting with one preview in the detail, through `createImageBitmap`, and only for the image a person opens.

If only one thing is to be done: D's grouping above the present table.
