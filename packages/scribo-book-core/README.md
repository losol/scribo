# @eventuras/scribo-book-core

Books made of pages, photo books first, in plain TypeScript: no React, no Lexical, no DOM. A book is data; this package holds the model, the operations that change it, the templates a page is made from, the book as a document, a layout in millimetres and validation. It runs the same in a browser, on a server and in an agent's tool.

**Early.** This is the first part of a larger design, in [`docs/spec.md`](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/docs/spec.md): a PDF and an editor come after it; the reader is `@eventuras/scribo-book-react`. The model may still change; pin a version.

```bash
pnpm add @eventuras/scribo-book-core
```

## A book in a few lines

```ts
import { applyOps, createBook, flowBook, layoutBook, validateBook } from "@eventuras/scribo-book-core";

let book = createBook({ title: "Summer" });

book = applyOps(book, [
  { op: "addAsset", asset: { id: "sea", width: 6000, height: 4000, alt: "The sea at dusk" } },
  { op: "addSpread", spread: { id: "s1", kind: "spread", template: "spread-full", slots: {} } },
  { op: "placePhoto", at: { spread: "s1", slot: "photo" }, asset: "sea", focus: { x: 0.3, y: 0.5 } },
]);

validateBook(book); // what is wrong or unwise, as codes
flowBook(book); // the book as a document: chapters, headings, figures
layoutBook(book, { target: "print" }); // every photo and text placed, in millimetres
```

## The entries

| Import | What it is |
| --- | --- |
| `@eventuras/scribo-book-core` | Everything below, from one place. |
| `@eventuras/scribo-book-core/book` | The model, `applyOp` and `applyOps`, `flowBook` and `outlineBook`. Loads no layout. |
| `@eventuras/scribo-book-core/templates` | The built-in templates and the `Template` type. |
| `@eventuras/scribo-book-core/grid` | `gridTemplate`: a template made from blocks on a grid. Loads no layout. |
| `@eventuras/scribo-book-core/layout` | `layoutBook` and `PrinterProfile`. |
| `@eventuras/scribo-book-core/validate` | `validateBook`. It lays the book out to measure it, so it loads the layout. |
| `@eventuras/scribo-book-core/suggest` | `suggestLayouts`, `suggestFor` and `suggestionOps`: layouts suggested for a page's content. Loads the layout. |
| `@eventuras/scribo-book-core/plan` | `planBook` and `planOps`: a pile of photos spread over a whole book, in sections and pages. Loads the suggestions. |

The package is built as one ES module per source file and has `"sideEffects": false`.

## The model

Lengths are millimetres, a photo's own size is pixels, and a place inside a photo or a template is a fraction from 0 to 1. The stored form is the `Book` as JSON.

- A **book** has a format (the page as cut, bleed, safe distance, gutter), a theme, a cover, an opening page, spreads, a closing page, and its assets.
- The **opening page** is page 1, a right-hand page, alone; the **closing page** is the last. Every **spread** between them is whole, so it can be moved anywhere. A book has `2 × spreads + 2` pages.
- A spread is one template across both pages (`kind: "spread"`), or a template for each page (`kind: "pages"`). A side left out is blank.
- The **cover** is one sheet of back, spine and front: one template across it (`kind: "sheet"`), or one for each panel (`kind: "panels"`).
- A **slot** of a template holds a photo (an asset, a focus point, a zoom) or a text (Markdown).
- An **asset** is a photo's id, its size in pixels and what is known of it (`alt`, `takenAt`, `meta`). It has no address: the host resolves an id to a file.

`createBook` gives an empty book of 210 × 210 mm; `FORMATS` and `DEFAULT_THEME` are what it starts from.

## Templates

A template is data: named slots, each a box given as fractions of the area it covers, inside the margins. An edge listed in `bleeds` runs to the paper's edge. The order of the slots is the reading order.

| Scope | Built in |
| --- | --- |
| `page` | `full-bleed`, `photo`, `photo-caption`, `two-up`, `two-stacked`, `three-up`, `grid-4`, `text`, `title` |
| `spread` | `spread-full`, `spread-photo-text` |
| `cover` | `cover-wrap`, `cover-wrap-blurb` |
| `spine` | `spine-title` |

A text slot has a `role` (`title`, `heading`, `body`, `caption`, `quote`), which says what the text is. A caption names the photo slots it is the caption of (`captionOf`); together they are one figure. A slot of a cover template says which `panel` its box is a fraction of, so a title on the front stays on the front whatever the spine's width.

Every function that reads templates takes `templates`, an app's own beside the built-in ones.

A book can also carry templates of its own, in `book.templates`: a layout made for one page of this book. They travel with the book, so it is drawn the same wherever it is opened, and every function reads them without being told. Of two templates with the same id, the book's wins over the app's, and the app's over a built-in one.

## A grid and blocks

A template's boxes are fractions, which nobody wants to count. `gridTemplate` makes a template from blocks on a grid instead: the area inside the margins cut into 12 columns and 12 rows (24 columns for a spread, so the fold is a grid line).

```ts
import { gridTemplate } from "@eventuras/scribo-book-core/grid";

const template = gridTemplate({
  id: "heading-and-three",
  scope: "page",
  blocks: [
    { kind: "text", role: "heading", cells: { column: 0, row: 0, columns: 12, rows: 2 } },
    { kind: "figure", cells: { column: 0, row: 2, columns: 12, rows: 6 } },
    { kind: "matrix", cells: { column: 0, row: 8, columns: 12, rows: 4 }, rows: [3] },
  ],
});
```

| Block | What it becomes |
| --- | --- |
| `photo` | One photo slot. An edge in `bleeds` runs to the paper's edge. |
| `text` | One text slot, with its `role`. |
| `figure` | A photo with its caption below it, in the block's last row (`captionRows` for more). |
| `matrix` | Photos in rows: `rows: [2, 3]` is two over three. With `captionRows`, one caption for them all. |

Cells count from 0 at the top left, and halves are allowed. Slots are named `photo-1`, `text-1`, `caption-1` and on, counted through the template, unless a block gives a `name`. What comes out is an ordinary `Template`: set it with `addTemplate` and `setTemplate`, or hand it in as one of the app's.

## Suggested layouts

`suggestLayouts` takes the photos and texts for one page or one spread and returns several layouts, best first. Each is a template with its slots filled.

```ts
import { suggestLayouts, suggestionOps } from "@eventuras/scribo-book-core/suggest";

const suggestions = suggestLayouts(book, {
  scope: "page",
  photos: ["boat", { asset: "ida", weight: 3, caption: "Ida on the pier." }, "ole"],
  texts: [
    { role: "heading", markdown: "The quay" },
    { role: "body", markdown: "We came late, and the boat was already in." },
  ],
});

book = applyOps(book, suggestionOps({ spread: "s1", side: "right" }, suggestions[0]));
```

- **Photos** are seated in rows, in columns, in a grid, or one large with the rest beside it, on the grid, in the order given: slot `photo-2` holds the second photo. Up to 16.
- **Straight lines:** the fewer places the photos' edges are at, the better a layout scores, so a grid whose lines run through beats staggered rows. Shares that are all but equal are made equal. While the page is not crowded (six photos or fewer), no photo is narrower or lower than a quarter of the page.
- **`weight`** says how much a photo matters beside the others: one with 3 is given about three times the area of one with 1. This is where a person's stars on a photo go.
- **Captions:** a photo's own `caption` goes right under that photo, and the two are one figure. Any of the photos may have one: one, some or all. Every photo that ends on the same line as a captioned one stops as much higher, with a caption or without: the line stays straight across the page, and the captions start level. Photos with captions stay inside the margins. A text with the role `caption` is one caption for all the photos, and goes under them.
- **A title and a description:** texts that are not captions go in a column beside the photos, or a band above or below, sized to what they need at their style's size, so none is cut. A title or a heading stands close over the text it heads: nothing is put between them. With a title and more, one arrangement puts the title above the photos and the rest below (`text: 'around'`).
- **Text starts at the left.** Nothing is centred: a title and a description stand at the left margin or at the photos' edge, and texts alone make a column from the left margin, at the head of the page or at its foot.
- **`whole`** on a photo shows all of it: its slot is cut to the photo's own shape, in its place in the arrangement, with the caption right under it, and it is never run to the paper's edge. The room it leaves stays paper.
- **Bleed:** each arrangement is tried inside the margins and, when no photo has a caption, with the photos run to the paper's edge.
- **The score** (0 to 1) weighs how little the photos are cropped, how well each one's area matches its weight, how much of the page they fill, how few lines the photos' edges make, whether a focus point, a sliver of a photo or a small photo lands at the fold of a spread, and, with `minPpi`, whether each has the pixels for its size. `parts` has each number. A layout that keeps less than 55 % of a photo, or leaves a sliver over the fold, is marked down hard.
- **The same content gives the same suggestions**, in the same order: nothing is random. **Few and good:** four at most unless `count` asks for more, one of each kind while other kinds are left, none that looks like one already in the list, and none that scores far under the best. A page may get fewer than four.

`suggestFor(book, place)` suggests other layouts for what a page or a spread already holds: the button that shuffles a page. A caption stays with its photo. `suggestionOps(place, suggestion)` gives the operations that set one: the template goes into the book's own, is set, and filled.

The generator lays out one page or one spread. A whole book is the plan's.

## A plan for a whole book

`planBook` takes a pile of photos and shares them between sections and pages. `planOps` turns the plan into operations: it adds the spreads and asks `suggestLayouts` for each page.

```ts
import { planBook, planOps } from "@eventuras/scribo-book-core/plan";

const plan = planBook(
  book,
  [
    { asset: "boat", stars: 5 },
    { asset: "ida", caption: "Ida on the pier." },
    { asset: "bench", tags: ["Woodwork"] },
    { asset: "blurred", stars: 0 },
  ],
  { order: "mixed", gather: ["Woodwork"], pages: 60 }
);

const { ops, problems } = planOps(book, plan);
book = applyOps(book, ops);
```

- **A photo** names an asset that is in the book. Its time is `takenAt`, here or on the asset, read as the clock on the wall where it was taken: an offset is left out of it, so an evening abroad stays on its own day.
- **`stars`**, 0 to 5, 3 when left out. 0 leaves the photo out (the plan lists it in `leftOut`). A photo with more stars takes more of its page and shares it with fewer; one with 5 has a page to itself. In the layout the stars are the photo's `weight`.
- **Sections** come in the order the photos were taken. A day with many photos (`busyDay`, 6 unless given), with the busy days next to it, is a section of its own; so are the days of a named event (`events`, a title and its dates); the rest go by month. Photos with no date come last, in the order given.
- **Themes:** a photo may have several `tags`. With `order: "mixed"`, the tags named in `gather` each collect their photos from the whole book into one section, placed where its first photo falls. With `order: "themes"`, every tag is a section, before the dated ones. A photo is placed once, under its first gathered tag.
- **Titles** are made from the dates in the book's language, or are the event's or the tag's name. `guessed` says which a person never wrote: an editor should show those as suggestions. A section's title is the `heading` of its first page.
- **How many on a page:** `density` (`airy`, `normal`, `dense`) is how many stars a page holds, about two, four or eight photos of three stars. `pages` aims for a number of pages instead: the plan tries each fill and keeps the nearest.
- **Shapes together:** within a day, wide photos go before tall ones, so that a page mostly holds one kind and is cropped less. A photo left alone at the end of a section joins the page before it.
- **`planOps`** names the spreads `plan-001` and on (`prefix` gives another name), left page then right, and sets each page from its best suggestion, with a section's heading at the top where a good layout has it there. `problems` lists the pages where the captions had to go (`captions-dropped`) or nothing fitted (`not-placed`).
- **The same photos give the same plan.** Nothing is random, and nothing is stored: the plan is a value to show, change and set.

The plan fills inside pages only. It chooses no cover photo, writes no text beyond the titles, and does not keep one look (bleed or margins) through the book.

## Operations

Every change is a plain object, applied by a pure function: `applyOp(book, op)` gives a new book and leaves the old one as it was, and `applyOps` applies all of a list or none. An editor's buttons and an agent's tool calls make the same objects.

| Op | What it does |
| --- | --- |
| `setTitle`, `setLanguage`, `setFormat`, `setTheme` | The book's own. `setTheme` merges, text styles by name. |
| `addAsset`, `updateAsset`, `removeAsset` | A photo's facts. An asset a slot shows is not removed. |
| `addSpread`, `moveSpread`, `removeSpread` | `before` names the spread to go in front of; without it, last. |
| `setTemplate`, `clearPlace` | A template at a place: a spread or one side of it, the opening or closing page, the cover's sheet or a panel. |
| `placePhoto`, `setText`, `clearSlot` | A slot's content. |
| `addTemplate`, `removeTemplate` | A template of the book's own. Adding the same one again changes nothing; another under a taken id is refused, and one that is set is not removed. |

`setTemplate` keeps what the new template can take: a slot of the same name and kind keeps its content, and what is left fills the slots still empty, kind by kind. A photo that finds no slot is still among the assets; a text that finds none is dropped.

What cannot be is refused with a `BookOpError` and its `code`: `unknown-slot`, `wrong-kind`, `wrong-scope`, `asset-in-use` and so on. What is allowed but unwise is validation's.

## The book as a document

`flowBook(book)` gives the book with no positions in it, in reading order: a `chapter` for each place with a `title` slot (what follows belongs to it), `heading`, `paragraph`, `quote`, `figure` (one or more photos and their caption) and `page-break`. A reader draws it as `<section>`, `<h2>`, `<figure>` and `<figcaption>`; an agent reads it as text. `outlineBook` lists the chapters with their pages.

A slot's text is Markdown. `readText(markdown)` gives it as paragraphs of runs (plain, bold, italic, code, a link, a line break), which is what a renderer sets; `plainText` and `oneLine` give its words alone. None of them is a Markdown parser: a slot's role says what the text is, so block marks stay as written. [`@eventuras/scribo-book-react`](https://github.com/losol/scribo/blob/main/packages/scribo-book-react/README.md) is the reader built on these.

## Layout

`layoutBook(book, { target })` places everything. Out come the cover and every page, blank ones too, each with its `trim`, its `bleed` and its items in reading order:

- a **photo** has its `clip` (what is seen), its `image` (where the whole photo lies, larger where it is cropped), where its focus point lies and its `ppi` as printed;
- a **text** has its box, its `lines` and the `font` it was set in (see «Text» below);
- a photo across a spread is two items, one a page, cut at the fold (`across`);
- `slots` lists every slot's box, filled or not, for an editor to drop into.

A page's coordinates start at the top left of the page as cut. A page has bleed on its outer edges and none at the fold. `target: "screen"` clips at the trim and crops each photo exactly as the print does.

The cover is one sheet with `back`, `spine` and `front`. The spine's width comes from a `PrinterProfile` (`spineWidth(pages)`); with none it is a guess, and `spineKnown` is false. A photo across the sheet is not cut at the folds. Text on the spine is turned a quarter (`turn`), and left out where the spine is thinner than the printer's `minSpineForText`.

## Text

The layout sets every text in lines, once, so the screen, a server and a PDF break the same lines. A text item has `lines` (each with its `text`, its left edge `x`, its top `y`, its `baseline`, its `width` and which `paragraph` it is in, in millimetres from the top left of the item's `box`) and `font` (the family, the size in points, the weight, the line height and the alignment). For a turned text, on a spine, the lines are placed in the box turned back upright, and stand in the middle of the spine's width.

It is set with [`@eventuras/ratio-ui-core`](https://www.npmjs.com/package/@eventuras/ratio-ui-core)'s poster code, the package's one dependency, pinned at an exact version. Text is measured from tables of advance widths read from the font files, not in a browser. What follows from that:

- **A text style with a size range shrinks to fit.** `size: { max, min }` is set at the largest size, to half a point, that fits the slot. A text that does not fit at its smallest size is cut after the last line that fits, with an ellipsis, and the item says `overflow`.
- **A text is set in one weight, in its words alone.** Marks in the Markdown (bold, italic, a link) are kept in the book and in the item's `markdown`, and not set on a page yet. A slot is regular or bold as a whole, by its style.
- **Four families have tables:** Source Sans 3, Source Serif 4, Fira Sans and Fira Sans Condensed (`MEASURED_FAMILIES`). Another family is set in its own name but measured as Source Sans 3, so its lines may run short or long. Give its widths in `typefaces` to set it exactly:

  ```ts
  import { tableMeasure } from "@eventuras/ratio-ui-core/posters";

  layoutBook(book, {
    target: "print",
    typefaces: { "Playfair Display": { ascent: 1.08, descent: 0.25, measure: tableMeasure(chars, widths) } },
  });
  ```

- **The tables cover Latin with Nordic and Western European letters.** Another character is measured at the average width.
- **No hyphenation and no justification.** Lines break at spaces; a word wider than the box is split.
- Between two paragraphs there is half a line.

On a spine whose width is a guess (no printer's profile), a text too large for it is left out and nothing is reported: the spine is not known yet.

## Validation

`validateBook(book, { printer, for, typefaces })` returns issues as codes, errors first: the host writes the sentences.

| Code | When |
| --- | --- |
| `missing-asset`, `unknown-template`, `unknown-slot`, `wrong-kind`, `wrong-scope` | The book points at what is not there. Errors. |
| `low-resolution` | A photo has fewer pixels per inch as printed than the printer wants (300 with no printer). An error under half. |
| `focus-in-gutter`, `focus-on-spine` | A photo crosses a fold, and the focus point someone gave it is in the fold. |
| `empty-slot`, `caption-without-photo` | |
| `page-count`, `spine-too-thin`, `spine-unknown`, `text-near-fold` | Against the printer. `spine-unknown` only with `for: "print"`. |
| `text-overflow` | A text does not fit its slot at its smallest size, and is cut. An error. |
| `unmeasured-face` | The theme names a family with no width table, and the host gave none in `typefaces`. A warning. |
| `marks-not-set` | A text has marks that a page sets plain. A note. |
| `missing-alt`, `unused-asset`, `repeated-photo` | Notes. |
