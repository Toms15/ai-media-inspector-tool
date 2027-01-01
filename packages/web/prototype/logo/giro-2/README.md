# Logo prototype, second round (issue #149, part 1)

The owner found A, B and C too illustrated, and asked for something abstract: one solid form, one or two cuts, black and white, and a name with a strong character. Here are five marks, D to H. Throwaway: nothing here goes to `main`.

- `confronto.html`: the comparison, in Italian. Opens by itself, with no network.
- `confronto.png`: the five side by side. `segno-*.png`: one sheet each. `carattere.png`: the three trials of type.
- `link-*.png`: drafts of the image for shared links, 1200 × 630.
- `marks/`: the marks, one colour (`currentColor`), and `-telefono`, white on black to the edges. No mark needs a small form: the same drawing is used at 16 px, with its straight edges on whole pixels.
- `lockup/`: mark and name, on two lines, and `-riga`, on one line for the header. The words are outlines.
- `lettere.json`: those outlines. `make.mjs` makes all the rest again, from the root, on Node 24: `npm run build -w packages/web && node packages/web/prototype/logo/giro-2/make.mjs`

No mark uses an accent colour: none gained from it.

## Ranking

1. **D**: the clearest idea, and the one most ours. A circle and an edge, and the whole theme is there.
2. **E**: the finest thought, a shape that is seen only from what it left. A little less solid than D.
3. **H**: the simplest, and the nearest to "one solid shape". The easiest to redraw, but also the easiest to mistake for someone else's.
4. **F**: friendly, with a silhouette of its own; its meaning must be told.
5. **G**: well built and compact, but the leaf comes to mind first.

## The marks

The resemblances are from memory. No search of registered trademarks was made: do one before the choice becomes final.

### D: in and out

One circle across an edge: solid outside, hollow inside. The form and its imprint are the same thing.

- **Strong:** positive and negative in a single gesture; good weight; clear at 16 px.
- **Weak:** the block with its round corners can be read as the letter "D", which is not our initial.
- **Comes near:** the "contrast" icon (a circle, half black), which has no block around it.

### E: what stays

Two blocks, and between them a circle that nobody drew: it is seen only from the trace it left.

- **Strong:** the idea is the tool's own, evidence of something by its mark; the empty part is as strong as the full one.
- **Weak:** two pieces, so less compact; a quick look can find an "S", or the two arrows of "synchronise".
- **Comes near:** the "sync" icons, and the many marks made of two interlocked corners.

### F: the same half

A large half circle and, across the same line, a small one: an origin, and the trace left of it.

- **Strong:** a silhouette that needs no container; soft and compact; one path.
- **Weak:** abstract to the point that the idea must be told; can be read as a "6", a "b" or a shell. Narrower than the others, so it looks smaller in the tab.
- **Comes near:** the "b" of Beats, for the rounded weight (that one is a line inside a disc).

### G: turned

A form, and inside it the same form turned by a quarter: the full and the empty are twins.

- **Strong:** the most compact; the one that works best as an icon; shape and counter-shape are equal by construction.
- **Weak:** reads as a leaf, so as ecology, and someone may see an eye. At 16 px the curves of the inner form nearly become a square.
- **Comes near:** the many leaf marks of energy and food brands. The Content Credentials pin has one square corner on a round form: here there are two, opposite, and no letters, but it is the nearest of the five to it.

### H: pushed

A square pressed at one corner: the arc that goes in on one side comes out equal on the other.

- **Strong:** one path, two arcs, no holes; remembered after one look; the sharpest at 16 px.
- **Weak:** the press is understood only when told; it is a basic shape, which others surely use. It can be read as a wing or a bend in a pipe.
- **Comes near:** no single mark I can name, but the family of "quarter circle" modular marks.

## The type

**Archivo**, black (900) and at its widest (125), by The Archivo Project Authors, SIL Open Font License 1.1, from the npm package `@fontsource-variable/archivo` 6.0.3. "AI Image Provenance" is the same font at weight 600. Only the outlines of these words are here, not the font.

- **Why this one:** wide and square-shouldered, with flat cuts that answer the straight edges of the marks. Its two-storey "a" also keeps it away from the name in the owner's reference.
- **Mona Sans**, 900 and 125 (`@fontsource-variable/mona-sans` 6.0.2, OFL 1.1): very close in strength, but it is GitHub's own typeface, and its "a" is like the one in the reference.
- **Unbounded**, 800 (`@fontsource-variable/unbounded` 6.0.2, OFL 1.1): more character, but the "a" and the "t" draw the eye away from the mark.
- Archivo 800, Hubot Sans, Encode Sans, Anybody, Bricolage Grotesque, Syne and Sora were also looked at.

## Left out

79 sketches in four rounds, many of them versions of the same idea. The ideas that fell:

| Idea | Why |
| --- | --- |
| Ball resting in its hollow | A person, head and shoulders |
| Tile with a bite on one side and a bump on the other | A jigsaw piece, the sign of plugins |
| Disc over the corner of a square | Too near to the Content Credentials pin |
| Dot and the arc around it | The feed icon, or a notification badge |
| Dome with a bowl cut in it | A smiling face |
| Bars pressed by a ball | A chart, or an audio level |
| Two overlapping forms, empty where they meet | The "exclude" command of every drawing program |
| Halves of a disc that slip | Seen too often |
| Disc with a slot from the edge | The power button, or a "U" |
| Form with a parallel trace behind it | Two thin ends that vanish at 16 px; H says it with less |
| Two sheets, one under the other | The "layers" icon, or an "S" |
| Discs that suggest a square between them | E does it better |
| F lying down | A cap |

## To know for part 2

- A black mark disappears in a dark tab. The tab icon needs either a `prefers-color-scheme` rule in its SVG, which not every browser follows, or the version on a black ground.
- The name on one line is about 310 px wide at the height of the header: on a phone only the mark and "Imprinta" would fit.
- The opening was not tried on a small phone or in a low window.
