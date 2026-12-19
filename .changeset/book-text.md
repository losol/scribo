---
"@eventuras/scribo-book-core": minor
"@eventuras/scribo-book-react": minor
---

**Text set in lines.** `layoutBook` now sets every text, once, so the screen and a print break the same lines: a text item has its `lines` (each with its text, place, baseline and width, in millimetres from the item's box) and the `font` it was set in. A text style with a size range shrinks to the largest size that fits its slot; a text that does not fit at its smallest size is cut with an ellipsis and marked `overflow`. Text is measured from tables of advance widths, with `@eventuras/ratio-ui-core`'s poster code, which is now the core's one dependency, pinned at an exact version. Source Sans 3, Source Serif 4, Fira Sans and Fira Sans Condensed have tables; for another family, give its widths in the new `typefaces` option of `layoutBook` and `validateBook`. A text is set in one weight, in its words alone: marks are kept in the book and not set on a page yet.

`validateBook` gains three codes: `text-overflow` (error), `unmeasured-face` (warning) and `marks-not-set` (info).

`@eventuras/scribo-book-react`: the page view draws the layout's lines, each where the layout put it, and no longer lets the browser break them. A text that was cut carries `data-overflow`. On a spine whose width is a guess, a title too large for it is left out.
