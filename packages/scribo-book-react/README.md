# @eventuras/scribo-book-react

A reader for the books of [`@eventuras/scribo-book-core`](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/README.md), in React. It draws a stored book two ways: as one column of plain elements, and as pages and spreads laid out as printed. No editor, no Lexical, no stylesheet.

**Early.** This is the second part of a larger design, in [`docs/spec.md`](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/docs/spec.md). The editing surface comes later, at `./surface`. Pin a version.

```bash
pnpm add @eventuras/scribo-book-react @eventuras/scribo-book-core react
```

## A book on a page

```tsx
import { BookFlow, BookOutline, BookView } from "@eventuras/scribo-book-react/reader";

// The host keeps the photos. The reader asks for each width it offers the browser.
const imageUrl = (asset, pixelsWide) => `/photos/${asset.id}?w=${pixelsWide}`;

<BookView book={book} imageUrl={imageUrl} />   // pages and spreads
<BookFlow book={book} imageUrl={imageUrl} />   // one column
<BookOutline book={book} />                    // the chapters, as links
```

`book` is a `Book` from the core, as stored. Every `<img>` gets a `srcset` of the widths 320 to 3840 that the photo is wide enough for, and nothing wider than the original is asked for.

## `BookFlow`: the book as one column

The book as a document: an `<article>` with the title as its heading, a `<section>` for each chapter named by its heading, `<figure>` and `<figcaption>` for a photo and its caption, `<p>` and `<blockquote>` for text. This is the view for a phone, for a screen reader and for anyone who wants text that reflows.

It has no look of its own: it takes the typography, colours and dark mode of the page it is on. Dress it through its class names (`scribo-book-flow`, `-title`, `-chapter`, `-chapter-title`, `-heading`, `-paragraph`, `-quote`, `-figure`, `-photo`, `-caption`, `-page-break`). A figure says how many photos it holds in `data-photos`.

| Prop | |
| --- | --- |
| `headingLevel` | The level of the book's title, 1 when not said. Chapters are one below it, headings one below what they are under, so no level is skipped. |
| `hideTitle` | Leave the title out, where the page around the book shows it. |
| `pageBreaks` | Mark where each page ends, with an `<hr>`. |
| `sizes` | The `sizes` of every photo: how wide the column is. `100vw` when not said. |
| `templates` | Templates of the app's own, beside the built-in ones. |
| `idPrefix` | What the chapters' ids start with, where one page holds several books. |

`BookOutline` is a `<nav>` with a link to each chapter of the flow (`chapterId` gives the id). Give it `href` to lead somewhere else, such as a stop of the page view, and `pages` to show page numbers. A book with no chapters gives no outline.

Marks in a text (bold, italic, code, links) are drawn. A link is followed only to the web, to mail or to a place on the same site; any other address is drawn as its text.

## `BookView`: the book as pages

The front cover, page 1, the spreads, the last page and the back cover, one stop at a time. Page 1 is a right-hand page and stands alone, as it does in the book; the last page is a left-hand page. The pages look as printed: their colours and faces are the book's theme, not the site's, and everything scales with the width the view is given.

- **Spreads or single pages.** `pages="spread"`, `pages="single"`, or `auto` (when not said): spreads where the view is at least `singleBelow` pixels wide (640), one page at a time under that.
- **Turning.** The arrow keys, Page Up and Page Down, Home and End turn the pages when the view has focus. Two plain buttons and the position are drawn under the book; `controls={false}` leaves them out for a host with its own.
- **An address for every stop.** A stop has a key: `front`, `p1`, `p2-3`, `back`. Give `at` and `onAtChange` to keep it in the URL, or `defaultAt` to let the view keep it. An address from the other way of showing pages leads to the stop with the same first page, so a reader keeps their place when the window narrows. `bookStops`, `stopOfPage` and `stopIndex` give the stops to a host that draws its own controls or links an outline to pages.
- **Nothing moves** when a page turns. A host that wants a transition adds it on `data-at`, and leaves it out under `prefers-reduced-motion`.
- **A photo across the fold** is drawn on both pages, each showing its half, and named to a screen reader once.

A text's lines are `scribo-book-line` spans inside its element, and a text that was cut to fit carries `data-overflow`.

The same elements as in the flow, each in its place: a page is a `<section>` named by its number, a photo and its caption are one `<figure>`, a `title` text is a heading (`headingLevel`, 2 when not said) and a `heading` text one below it.

`BookPage` and `BookCover` draw one page and the cover (`panel="front"`, `"back"`, or `"sheet"` for the whole cover laid flat, with the spine) on their own, for a thumbnail or a preview. Both take a layout from `layoutBook(book, { target: "screen" })`.

### What the page view needs from the app

- **The fonts.** The lines of a text come from the layout, which breaks them by the widths of the theme's faces; each is drawn where the layout put it and never broken again. So load the faces the theme names: in a fallback face the lines keep their breaks but run a little short or long. A page names the theme's faces (`Source Serif 4` and `Source Sans 3` in the default theme) and falls back to `serif` and `sans-serif`. The app loads the font files.
- **Styles for the controls** and anything round the book: `scribo-book-view`, `-stage`, `-page`, `-cover`, `-blank`, `-controls`, `-previous`, `-next`, `-position`. The view carries `data-pages` (`spread` or `single`) and `data-at`.
- **A shadow, if any, on the pages** (`box-shadow` on `.scribo-book-page` and `.scribo-book-cover`), not as a `filter` on the stage: in Chromium a filter there lets a cropped photo catch clicks outside its page.

The page view sets styles on its elements, since they are what puts each part in its place: positions as percentages of the page, and text sizes in container units (`cqw`), so the page needs a browser with container queries.

## Words

The reader's own words (the names of pages and covers, the two buttons, the position, the outline's name) are English when not said. Give others through `labels`:

```tsx
<BookView
  book={book}
  imageUrl={imageUrl}
  labels={{
    page: (number) => `Side ${number}`,
    frontCover: "Forside",
    backCover: "Bakside",
    previous: "Forrige",
    next: "Neste",
    position: (shown, pages) => `${shown} av ${pages}`,
  }}
/>
```

## Not here yet

- Bold, italic and links inside a text on a page: the core sets a text in one weight, in its words alone. The one-column view draws them.
- The editing surface. The PDF is [`@eventuras/scribo-book-pdf`](https://github.com/losol/scribo/blob/main/packages/scribo-book-pdf/README.md).
- Page-turn animation, zoom, a full-screen mode: the host's, round the view.
