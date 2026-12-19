---
"@eventuras/scribo-book-react": minor
"@eventuras/scribo-book-core": minor
---

**New package: `@eventuras/scribo-book-react`, a reader for Scribo's books.** At `./reader`: `BookFlow` draws a book as one column of plain elements (an article, chapters as sections, photos as figures with captions) that takes the look of the page it is on; `BookView` draws it as pages and spreads laid out as printed, from front cover to back cover, with spreads on a wide view and single pages on a narrow one, pages turned with the keyboard or two plain buttons, and an address for every stop. `BookOutline` lists the chapters, and `BookPage` and `BookCover` draw one page or the cover on their own. The host hands in `imageUrl(asset, pixelsWide)` and every photo gets a `srcset`. No Lexical, no stylesheet. Text on a page is placed in its box and broken by the browser; lines set as printed come with the text layout.

`@eventuras/scribo-book-core` gains `readText(markdown)` at `./book`: a slot's text as paragraphs of runs (plain, bold, italic, code, a link, a line break), for a renderer to set.
