# Logo prototype, eighth round: the word itself (issue #149, part 1)

No symbol. In "imprinta" the two letters "i" are identical but for the dot: solid on one, hollow on the other. Two things that look the same, and a small sign that tells them apart. Black and white only. Throwaway: nothing here goes to `main`.

- `parola.html` / `parola.png`: the three words large, then each in a copy of the built page, the browser tab, the phone and a chat. `nella-pagina-<id>.png` has one word each.
- `parole/`: `<id>.svg` is the word; `-due-righe` adds "AI Image Provenance" below, as wide as the word; `-testata` and `-testata-una-riga` are drawn for the header and must be shown at their own size.
- `forma-piccola/`: the tab icon, and the phone icon at 180 px.
- `make.mjs` makes the page and the PNGs again, from these SVGs and the built page.

| | Font | Why this one | Weak side |
| --- | --- | --- | --- |
| **W1**, favourite | Outfit 500 | Round letters set off the square dots; the calmest | The "t" is a plain cross, a little cold |
| W3 | Mona Sans 500, widest | Wide and recognisable, still quiet | Takes the most room; it is the typeface GitHub made |
| W2 | Inter 600 | The most neutral, the most compact | Inter is everywhere: only the dots are its own |

## Decisions

- **The hollow dot is on the second "i".** The word starts with a normal "i", and the eye finds the difference after it. With the hollow one first, the word looked unfinished at its start.
- **Square, not 4:3.** The photo proportion looked like an accent over the letter ("ī"), and hung further out over the neighbours. Corners are sharp, like the ends of the letters.
- **Size:** the dot is 2.4 stems wide (2.3 in W2) and its wall 0.72 of a stem: a wall as thick as a stem closed the hole. Some space was added around the second "i".
- **In the header** the dots are 6 px with a wall and a hole of 2 px, on whole pixels; from the top of the dot to the baseline the word is 19 px.
- **The small form is the two dots side by side.** The "i" with the hollow dot looked like a person or a keyhole. The pair is 7 + 2 + 7 px at 16 px and doubles at 32, so it is sharp at both. It is only 7 px high in the tab.

## Resemblances

From memory; no search of trademarks was made. The pair of dots: Flickr (two round dots, also about photos, in pink and blue), two checkboxes, a pair of eyes. Square dots on the "i" are common in wordmarks; one solid and one hollow in the same word I do not recall. The hollow dot can be taken for a checkbox, but there is no check mark in it.

## Type

All SIL Open Font License 1.1, as outlines; about fifty fonts were tried. "AI Image Provenance" is the same font at weight 400.

- Outfit, The Outfit Project Authors, `@fontsource-variable/outfit` 6.0.1
- Inter, The Inter Project Authors, `@fontsource-variable/inter` 6.0.3
- Mona Sans, The Mona Sans Project Authors, `@fontsource-variable/mona-sans` 6.0.2 ("Mona" is a reserved font name: it limits renamed fonts, not a logo)
