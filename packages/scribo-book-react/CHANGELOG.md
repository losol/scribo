# @eventuras/scribo-book-react

## 0.1.0

### Minor Changes

- [#86](https://github.com/losol/scribo/pull/86) [`f4d362c`](https://github.com/losol/scribo/commit/f4d362ce130c129fbcf10e933a67ddcbd1b60543) Thanks [@losolio](https://github.com/losolio)! - **New package: `@eventuras/scribo-book-react`, a reader for Scribo's books.** At `./reader`: `BookFlow` draws a book as one column of plain elements (an article, chapters as sections, photos as figures with captions) that takes the look of the page it is on; `BookView` draws it as pages and spreads laid out as printed, from front cover to back cover, with spreads on a wide view and single pages on a narrow one, pages turned with the keyboard or two plain buttons, and an address for every stop. `BookOutline` lists the chapters, and `BookPage` and `BookCover` draw one page or the cover on their own. The host hands in `imageUrl(asset, pixelsWide)` and every photo gets a `srcset`. No Lexical, no stylesheet. Text on a page is placed in its box and broken by the browser; lines set as printed come with the text layout.
  
  `@eventuras/scribo-book-core` gains `readText(markdown)` at `./book`: a slot's text as paragraphs of runs (plain, bold, italic, code, a link, a line break), for a renderer to set.

- [#87](https://github.com/losol/scribo/pull/87) [`a404a0d`](https://github.com/losol/scribo/commit/a404a0deaa15b02d7b96d2b5ea6e1f8e3bd077fb) Thanks [@losolio](https://github.com/losolio)! - **Text set in lines.** `layoutBook` now sets every text, once, so the screen and a print break the same lines: a text item has its `lines` (each with its text, place, baseline and width, in millimetres from the item's box) and the `font` it was set in. A text style with a size range shrinks to the largest size that fits its slot; a text that does not fit at its smallest size is cut with an ellipsis and marked `overflow`. Text is measured from tables of advance widths, with `@eventuras/ratio-ui-core`'s poster code, which is now the core's one dependency, pinned at an exact version. Source Sans 3, Source Serif 4, Fira Sans and Fira Sans Condensed have tables; for another family, give its widths in the new `typefaces` option of `layoutBook` and `validateBook`. A text is set in one weight, in its words alone: marks are kept in the book and not set on a page yet.
  
  `validateBook` gains three codes: `text-overflow` (error), `unmeasured-face` (warning) and `marks-not-set` (info).
  
  `@eventuras/scribo-book-react`: the page view draws the layout's lines, each where the layout put it, and no longer lets the browser break them. A text that was cut carries `data-overflow`. On a spine whose width is a guess, a title too large for it is left out.

### Patch Changes

- Updated dependencies [[`6df3117`](https://github.com/losol/scribo/commit/6df311784b6ec058a3aaddfd84406f3fea3acc61), [`cd82d7f`](https://github.com/losol/scribo/commit/cd82d7f8bdd6c492e66e7f8b28f32f46b2b0efbf), [`fa76c34`](https://github.com/losol/scribo/commit/fa76c346003e8213a16a38fefe33a93c467c8dd5), [`f4d362c`](https://github.com/losol/scribo/commit/f4d362ce130c129fbcf10e933a67ddcbd1b60543), [`679672f`](https://github.com/losol/scribo/commit/679672ff9ca8ff20c638ee9e30312ec82ac86834), [`a404a0d`](https://github.com/losol/scribo/commit/a404a0deaa15b02d7b96d2b5ea6e1f8e3bd077fb)]:
  - @eventuras/scribo-book-core@0.1.0
