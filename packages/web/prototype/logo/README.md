# Logo prototype (issue #149, part 1)

Three variants for the owner to choose from. Throwaway: nothing here goes to `main`.

- `confronto.html`: the comparison, in Italian. Opens by itself, with no network.
- `confronto.png`: the three side by side. `variante-a.png`, `variante-b.png`, `variante-c.png`: one sheet each.
- `link-*.png`: drafts of the image for shared links, 1200 × 630.
- `marks/`: the SVGs. `-full`, `-small` (16 to 32 px), `-phone` (no rounded corners, the phone cuts them), `-mono` and `-small-mono` (one colour, `currentColor`).
- `make.mjs`: makes the page and the PNGs again. From the root, on Node 24: `npm run build -w packages/web && node packages/web/prototype/logo/make.mjs`

The header and the opening are the built page's own HTML and styles, with the mark added.

## Recommendation

**B.** It is the one that says "Imprinta" and not "an app about images", the sharpest at 16 px, and practically the same drawing at every size. C is the second choice, if a link with images matters more than the initial. A only if looking the same as the plugin comes first.

## A: the plugin's icon

A photo, and a lens that shows its rows of data. The full mark is the plugin's `icon.svg` with the same drawing and colours. The small form is only the lens, filled with the plugin's dark green: the white lens with amber rows had too little contrast (2.0:1, now 6.1:1).

- **Strong:** one family with the plugin from the first day; says "look into an image" with no explanation.
- **Weak:** a magnifier is the most common sign there is, and in the tab it reads as "search". The full and the small form look like two different marks. The full one is pale: hill on sky is 2.1:1, and the cream tile fades on white (1.1:1).
- **Comes near:** the icon of Preview on macOS (photos and a loupe), and many generic "search image" icons.

## B: die and print

The initial "I", half cut into a block and half printed on paper: one shape and the imprint it leaves. The small form only has thicker serifs, on the pixel grid at 16 px.

- **Strong:** its edges fall on whole pixels at 16 px; recognisable in one colour; two flat colours; tied to the name.
- **Weak:** says nothing of images or of data, so it needs the name beside it. An "I" cut in two can be read as a pattern before it is read as a letter. Vermilion is not far from the page's red for errors (`#b3261e`); the colour can change without touching the drawing. On a dark active tab the red edge is faint (2.3:1), and the white half carries the shape.
- **Comes near:** Instapaper (a black serif "I"), and the "Block I" of the University of Illinois (an orange slab "I", the closest in colour). Neither is split in positive and negative. Other marks with a split initial surely exist.

## C: the reflection

The mountains of every "image" icon, which are reflected below as rows of data: the image, and what it carries with it. The amber row is the one that matters. The small form has two thicker rows in place of three.

- **Strong:** the only one that shows both the image and its data without a magnifier; lively, good on a phone and in a shared link.
- **Weak:** who does not know the idea may see a mountain or travel app. The second peak softens at 16 px. On a dark active tab the blue tile is faint (1.9:1), but the white and amber stand out.
- **Comes near:** the generic "image" icon, which it quotes on purpose, and the many outdoor brands with mountains. Blue with yellow recalls IKEA, in colour only.

These likenesses are from memory. No search of registered trademarks was made: do one before the choice becomes final.

## Concepts left out

| Concept | Why |
| --- | --- |
| Photo with a corner peeled off, data under it | Reads as a sticky note; the data vanish at 16 px |
| Sun over the sea, reflected as rows | Sharp at 16 px, but it is a sunset: holidays. It became C |
| Ridges of a fingerprint around an "I" | Reads as a rainbow or a door, and a fingerprint suggests biometrics |
| "I" made of rows of data | Too near to IBM's stripes, and to the "centre text" icon |
| Photo with a caption in its margin | An instant photo; the same as any gallery icon |
| Strip of data that comes out of the photo | Confused under 32 px |
| Block and its shifted outline | Reads as "copy" |
| Photo that turns into rows at its right | Reads as an "E" |
| "i" made of a sun and a hill | Reads as a person |
| Mountain made of ridges | Reads as a military rank or an arrow up |
| Edge of a film strip | Too many parts at 16 px; says "video" |
| Rubber stamp or seal | Not drawn: it would read as a certificate |
