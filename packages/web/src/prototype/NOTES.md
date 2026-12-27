# PROTOTYPE: six ways of showing a Report

Throwaway, never merged. `npm run prototype`, then http://localhost:4190/, which opens F. Arrows (bar or keys) change variant and keep the Scan; "Carica dati di esempio" gives 63 images, "Carica 2.000 immagini" repeats them. The sample pictures are drawn on a canvas, their metadata is real and goes through the real core.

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

- **What is open at first.** The overview is closed; its bar and the count of each status, in words, stay in sight. "Da guardare" is open with its first group; the other groups and sections show title, count and what to do. The page is about 1,550 px high at 1280 both with 63 images and with 2,000 (D: 3,400 with 63). With 12 images or fewer, everything is open. A group shows 5 rows, then 50 more at a time.
- **The three numbers follow the filters, the overview does not.** The overview is where the filters are chosen, so it always describes the whole Report, and its title says so: "Dati di tutte le immagini (63)". The numbers and the groups say what is left and out of how many: "7 su 24". So two figures that differ never have the same name. Were the numbers to stay whole, "24" would stand above a list of 7.
- **Filters on** stay under the search, outside the overview, each with its own way to remove it. Sections and groups with no image left go away; the sections that remain open by themselves, and so do their groups when 12 images or fewer are left. Another filter forgets what was opened by hand.
- **Folders and one file:** a search by name or folder ("archivio 07 collina"). No tree: folders are seen only in the rows.
- **Dialog:** previous and next go through the whole group, also past the rows shown, by buttons and `←` `→`. On closing, the focus goes to the row of the last image seen, which may not be the one it was opened from.
- **"Il resto"** says that nothing was found *in the metadata that was read*, and there that no marker is not "not AI". D's own words, "nothing to act on", read as an all-clear, and were untrue of files of an unsupported format.
- **Previews:** a switch in the prototype's bar, off at first; on, they are in the rows and in the dialog.

**Cost in the real page:** no change to the CSP and no picture decoded, without previews. The code is that of D's groups and of E's overview, plus F's own: the present filters, table and pages would go, so part of it is a swap. To test: each image in exactly one group; the numbers under a filter; the focus after closing, after "Mostra altre" and after removing a filter; the arrows in the dialog. The CSV still has every image, whatever the filters.

**Still open:**
- Previews, yes or no: everything under "Pictures" below.
- Without the table nothing can be sorted, and IPTC, C2PA and software are seen only in the dialog or in the CSV.
- On a phone the page is about 2,200 px long as it opens: closing the first group too would save some 500 px, but then no image is in sight.
- "Da guardare" (15) and the status "Da verificare" (6) are close in words, and one holds the other. Another name for the section may help.
- Whether to link a folder's name in a row to the search for that folder.

## Changed from the first brief, A to E

- **D** has one more group to look at, "Metadati letti solo in parte" (Content Credentials or text that could not be read): their status is `no_marker`, and in A they are lost among the others. An image that declares AI and also has Content Credentials online stays with those that declare AI: each image is in one group only.
- **E:** the folder changes what the figures are about, while the figures only filter the table. The matrix has "Non noto" and "C2PA solo online" under it, because they are in none of its four cells or are a part of them.
- **C** has a search by name or folder, which no other variant has.
- **B:** the arrows move among the images, so Tab does not cross them all.

## What it would cost in the real page

**Pictures (B, C, D, and F with previews on).** The largest cost, and a decision of its own.
- *Policy:* object URLs need `blob:` in `img-src`. It opens no way to the network, but it is a looser policy to explain. There may be no need: with the page's present CSP, Chromium refuses the `blob:` image but `createImageBitmap(file, { resizeWidth })`, to be drawn on a canvas, works (tried here). It does not take SVG; Firefox and Safari are to be checked.
- *Hostile files:* today only our bounded reader touches the bytes. A preview hands the file to the browser's image decoders, a much larger surface, for every image on screen. The browser's sandbox is the only guard. The rule "metadata is hostile input" would need an ADR on this.
- *Memory:* the browser decodes the whole image, about 4 bytes per pixel: some 96 MB for one of 24 megapixels, before it scales it. Here URLs exist only near the screen (20 at most with 2,000 images, none left afterwards), but a screen of large photos can still be slow. The sample pictures are small, so this was **not** measured. The page must also keep the files for as long as the Report.
- *Formats:* no HEIC in Chromium and Firefox, no TIFF, PSD or raw; damaged files fail too. The stand-in shows the extension. For folders of iPhone photos the gallery would be mostly stand-ins.
- *Meaning:* a picture beside a status can suggest that the tool looked at the pixels. It never does.

**Size,** of the minified code alone, gzipped, without texts: B 2.9 kB, C 3.0, D 3.3, E 5.0, shared pieces 2.6. The page is 152 kB today. No dependency.

**Tests:** B: object URLs revoked, stand-in, grid keys. C: listbox keys, history on a phone, windowed rows. D: each image in exactly one group (a pure function, cheap to test in `packages/report`); the texts need the most care, since advice is easily read as a guarantee. E: folder × figures × sorting, the most combinations of all.

**Code:** C, D, E and F need `iptcDeclaration`, `c2paDeclaration` and `groupSignals`, which `@imprinta/report` does not export.

**Not checked:** a real screen reader (the column above is a judgement from the markup), Firefox, Safari, a real phone.

## Recommendation (given before F, on A to E)

**D as the first view, and C's list and detail as "all the images"**, in place of the present table. Two views, not five:

1. After a Scan, D: three numbers, what to look at with its advice, what declares AI by tool, the rest closed. It answers the question people come with, holds on a phone, and is also where the warnings read most naturally.
2. "Vedi tutte le immagini" opens C, with its search. From E take the **folder tree**, shown only when there is more than one folder, and the **proportional bar** above it as the status filter.
3. Leave out B as a view, and E's matrix: the counts by IPTC and C2PA serve few people, who have the CSV.
4. Do it first **without pictures**: D and C stand without them, and the CSP and the attack surface stay as they are. Then decide on pictures alone, starting with one preview in the detail, through `createImageBitmap`, and only for the image a person opens.

If only one thing is to be done: D's grouping above the present table.
