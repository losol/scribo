# Books in Scribo: the specification

The design the book packages are built to. It is changed in the same pull request as the
code it describes; where the two differ, the code and the package READMEs are right about
what exists, and this is right about where it is going. It is not on the docs site.

## Status

| Phase | State |
| --- | --- |
| 1. Core: model, operations, templates, the book as a document, layout of photos, validation | Built, in `packages/scribo-book-core` |
| 2. Reader | Built, in `packages/scribo-book-react` at `./reader`: `BookFlow`, `BookOutline`, `BookView`, `BookPage`, `BookCover`. The core's small text reader (`readText`) came with it |
| 3. Text set in lines | Built: `layoutBook` sets every text with `@eventuras/ratio-ui-core/posters` (pinned), a text item has its `lines` and `font`, the reader draws those lines, and `validateBook` has `text-overflow`, `unmeasured-face` and `marks-not-set`. Marks inside a line wait for Ratio UI (see «Text and fonts») |
| 4. PDF | Built, in `packages/scribo-book-pdf`: `renderPdf` gives the inside and the cover as two files, with page boxes, embedded fonts and the photos as the files they are; sRGB, or text in CMYK, an output intent where the host gives a profile, and PDF/X-4 on request. Not yet through a printer's preflight |
| 4b. Grid, blocks and suggested layouts | Built, in the core: `book.templates` (a book's own templates, with `addTemplate` and `removeTemplate`), `gridTemplate` at `./grid`, and `suggestLayouts`, `suggestFor` and `suggestionOps` at `./suggest`, for one page or one spread |
| 4c. A plan for a whole book | Built, in the core: `planBook` and `planOps` at `./plan` share a pile of photos between sections and pages by date, stars, tags and density, and set each page from its best suggestion. A photo can be shown `whole`. Not built: the cover, a look kept through the book, and what an editor keeps when a book is planned again (see «A plan for a whole book») |
| 5. Editor, and Los Office moved to this repository | Not started |
| 6. Agent surface | Not started. The operations and validation an agent uses are in phase 1 |

The code blocks below are sketches of the design. For what is built, the types in
`packages/scribo-book-core/src` are the reference.

## What it is

Books in Los Office, a Losol product: an editor for books made of pages, photo books first, built in Scribo as
notes and songs are. In it a person or an AI agent puts photos and
short texts on spreads, and the same book is read on the web and sent to a printer as PDF.

It follows the shape written music already has in Scribo: a model in plain TypeScript with a
layout that places everything (`@eventuras/scribo-music-core/score`), and renderers that only
draw (`@eventuras/scribo-notation/react`). A book is not flowing text, so it is not a Lexical
document. Its text is: every text in a book is written in a Lexical editor built on
`scribo-core`, from the first version (see «Text and Lexical»).

### Goals

- One stored book gives both the web reader and the print file, and the two agree.
- Everything the editor can do, an agent can do, through the same operations.
- A book made without care still looks right: templates, not free coordinates.
- A book on the web is a web document: headings, figures with captions and a reading order,
  not pictures of pages. See «Semantics» below.
- The packages keep no files. Photos, storage, accounts and ordering are the host's:
  Historia, on losol.no. See «The product».

### Not in the first version

- Free placement of frames, rotation, stickers, backgrounds, page numbers.
- Long flowing text across pages (a novel). The model leaves room for it; the layout does not do it.
- CMYK conversion, and talking to any printer's API.
- Editing by several people at once.

## Packages

| Package | What it is | Depends on |
| --- | --- | --- |
| `@eventuras/scribo-book-core` | The book model, the operations on it, validation, templates and the layout in millimetres. Plain TypeScript: no React, no Lexical, no DOM. | `@eventuras/ratio-ui-core`, at an exact version (it is beta and says to pin), for setting text. It has no dependencies of its own and no React, DOM or CSS. |
| `@eventuras/scribo-book-react` | The reader at `./reader` (`BookView` for pages, `BookFlow` for the book as one column), with no Lexical, and the editing surface for one spread at `./surface`. Plain elements with `scribo-book-` class names, as `scribo-react` does it. | book-core; for the surface also `scribo-core` and `lexical`, pinned as every Scribo package pins them |
| `@eventuras/scribo-book-pdf` | A book in, PDF bytes out: the inside pages as one file and the cover as another. | book-core, `pdf-lib` and its `fontkit` |

`scribo-book-core` runs in a browser, on a server and in an agent's tool, which is what makes
the agent side cheap: an agent's tool is a thin wrapper round functions that already exist.

Subpaths of the core, for the same reason as `./score` and `./song`: `./book` (the model,
the operations and the book as a document), `./templates`, `./grid`, `./layout`, `./validate`,
`./suggest` and `./plan`.
Validation measures photos as they are printed, so it loads the layout; the other three do not.

## The model

Lengths are millimetres. A photo's own size is pixels. A place inside a photo or a template
is a fraction from 0 to 1.

```ts
interface Book {
  version: 1;
  title: string;
  language?: string; // BCP 47, for the reader's lang attribute and hyphenation
  format: BookFormat;
  theme: Theme;
  cover: Cover;
  /** Page 1: a right-hand page, alone. Blank when left out. */
  opening?: PageFill;
  /** In reading order. Every spread is whole. */
  spreads: Spread[];
  /** The last page: a left-hand page, alone. Blank when left out. */
  closing?: PageFill;
  assets: Record<AssetId, Asset>;
  assets: Record<AssetId, Asset>;
}

interface BookFormat {
  /** One page, trimmed. */
  width: number;
  height: number;
  /** Cut off at the printer; a photo that reaches an edge reaches this far past it. */
  bleed: number;
  /** Text stays this far inside the trim. */
  safe: number;
  /** Extra kept clear at the fold, each side. 0 for a lay-flat book. */
  gutter: number;
}

interface Theme {
  /** Font names; the host maps a name to a file. */
  fonts: { display: string; body: string }; // the names of a Ratio UI theme's `font`
  /** Named text styles a slot can ask for: size, leading, weight, alignment. */
  text: Record<string, TextStyle>;
  background: string; // sRGB hex
  ink: string;
  /** The space between two photos in a template with several. */
  gap: number;
}

type Spread =
  /** One template across both pages. */
  | { id: SpreadId; kind: 'spread'; template: TemplateId; slots: Slots }
  /** Each page its own template. A side left out is a blank page. */
  | { id: SpreadId; kind: 'pages'; left?: PageFill; right?: PageFill };

interface PageFill {
  template: TemplateId;
  slots: Slots;
}

type Slots = Record<SlotName, SlotContent>;

type SlotContent =
  | {
      kind: 'photo';
      asset: AssetId;
      /** The point of the photo that must stay in view; the middle when not said. */
      focus?: { x: number; y: number };
      /** 1 fills the slot; more crops closer round the focus. */
      zoom?: number;
    }
  | { kind: 'text'; markdown: string; style?: string };

interface Asset {
  id: AssetId;
  /** Pixels of the original, upright (after EXIF orientation). */
  width: number;
  height: number;
  /**
   * What the picture shows, for a reader who cannot see it and for an agent.
   * An empty string says the picture is decoration; left out, nobody has said.
   */
  alt?: string;
  takenAt?: string; // ISO 8601
  /** The host's own: a file name, a place, people. Scribo passes it on untouched. */
  meta?: Record<string, unknown>;
}
```

Points to note:

- **Spreads, not pages**, because a photo book is composed by the spread and a picture may
  cross the fold. Pages fall out of spreads: `2 × spreads + 2`, with the two single pages.
- **The opening and the closing page are their own.** Page 1 and the last page have no
  facing page. Kept apart from the spreads, every spread is whole, and moving one to the
  front or the back never loses a side.
- **An asset has no URL.** The host resolves an id to a URL or to bytes, at the size asked
  for. The same book then works in the browser (a scaled image), in the PDF (the original)
  and in a test (nothing).
- **Text is Markdown**, the form Scribo's editors write, edited in a Lexical editor and read
  by the core with a small reader of its own. The first version writes paragraphs and line
  breaks only; see «Text and Lexical» for why, and for what comes after.
- **The stored form is JSON** of this model, with `version` for later changes. A short text
  format, as the score has, is not needed to store a book; `describeBook` below gives a
  readable outline.

### The cover

The cover is one sheet: back, spine and front, side by side, as it is printed and as it lies
when the book is open face down. It is filled as a spread is, in one of two ways:

```ts
type Cover =
  /** One template across the whole sheet: a photo that wraps from the back round the spine to the front. */
  | { kind: 'sheet'; template: TemplateId; slots: Slots }
  /** Each panel its own template. A panel left out is blank, in the theme's background. */
  | { kind: 'panels'; front: PageFill; back?: PageFill; spine?: PageFill };
```

A cover template has `scope: 'cover'` (the whole sheet) or `scope: 'spine'`; the front and the
back take ordinary page templates. Three things make a cover more than a wide spread:

- **The spine's width is not known when the book is made.** It comes from the page count and
  the paper, which only the printer knows, so it is in the printer profile, and it changes as
  spreads are added. A slot of a cover template therefore says which panel its box is a
  fraction of: `panel: 'back' | 'spine' | 'front' | 'sheet'`. A title on the front stays on
  the front, in the same place, whatever the spine does; only a `sheet` slot stretches.
- **Text on the spine is turned.** A spine slot's text runs along the spine, top to bottom by
  default (`direction: 'down' | 'up'`), on one line, set with `fitText` so it shrinks to the
  spine. Where the spine is thinner than the profile's `minSpineForText`, the layout leaves
  the text out and validation says so.
- **Two folds, not one.** A `sheet` photo is not cut at the spine: the cover is one page in
  the print file. The folds matter to validation instead.

The first cover templates: `cover-wrap` (one photo over the whole sheet, title on the front,
title on the spine), `cover-wrap-blurb` (the same with a text on the back), `spine-title`, and
for the front and back the page templates (`full-bleed`, `title`, `photo-caption`, `text`).

What validation adds for the cover:

| Code | When |
| --- | --- |
| `focus-on-spine` | A photo across the sheet, and the focus point someone gave it is on the spine or within the safe distance of a fold. |
| `spine-too-thin` | There is spine text and the spine is under `minSpineForText`. Warning: the text is left out. |
| `spine-unknown` | A cover is laid out for print with no printer profile, so with no spine width. Error for print, nothing on screen. |
| `text-near-fold` | Text on the front or back within the safe distance of the spine. |

On screen the reader shows the front alone before the first spread and the back alone after
the last, each a clip of the same layout, and can show the whole sheet flat. With no profile
it draws a spine of a nominal width. In the flow view the front's photo and title open the
book; the spine is left out, since it repeats the title.

## Templates

A template is data: named slots, each a box given as fractions of the page (or of the spread, or of a panel of the cover).

```ts
interface Template {
  id: TemplateId;
  scope: 'page' | 'spread' | 'cover' | 'spine';
  slots: SlotSpec[];
}

interface SlotSpec {
  name: SlotName;
  kind: 'photo' | 'text';
  /** Fractions of the area inside the margins, unless an edge is listed in `bleeds`. */
  box: { x: number; y: number; width: number; height: number };
  /** In a cover template: the panel the box is a fraction of. */
  panel?: 'back' | 'spine' | 'front' | 'sheet';
  /** In a spine template: which way the text runs. Down when not said. */
  direction?: 'down' | 'up';
  /** Edges where the box runs to the paper's edge and on into the bleed. */
  bleeds?: ('top' | 'right' | 'bottom' | 'left')[];
  /**
   * For a text slot, what the text is. It decides the element on the web and,
   * unless the content names another, the theme's text style of the same name.
   */
  role?: 'title' | 'heading' | 'body' | 'caption' | 'quote';
  /** For a caption: the photo slots it is the caption of. Together they are one figure. */
  captionOf?: SlotName[];
}
```

The order of `slots` is the reading order, whatever the boxes say.

Since boxes are fractions, one template serves every format, and the theme's `gap` and the
format's margins are applied by the layout, not written into each template.

A first set, about ten: `full-bleed`, `photo` (with margins), `photo-caption`, `two-up`,
`two-stacked`, `three-up`, `grid-4`, `text`, `title`, and for a spread `spread-full` and
`spread-photo-text`. An app can hand in more; the core's are a default, not a closed list.

### The book's own templates, the grid and suggestions

A book carries templates of its own in `book.templates`, beside the built-in ones and the
app's: a layout made for one page of this book. They are stored in the book so that it is
drawn the same wherever it is opened. `addTemplate` and `removeTemplate` change them.

Such a template is made in one of two ways, both in the core:

- **On a grid, from blocks** (`gridTemplate`, at `./grid`). The area is 12 columns by 12 rows,
  24 columns for a spread. A block takes a rectangle of cells: `photo`, `text`, `figure` (a
  photo with its caption) or `matrix` (photos in rows). The grid is how a template is made,
  not what is stored: what comes out is slots with boxes in fractions, like any template.
- **Suggested** (`suggestLayouts`, at `./suggest`): the photos and texts of one page or one
  spread in, several ranked layouts out, each a template with its slots filled. Photos are
  seated in rows, columns, a grid, or one large with the rest beside it. A photo may have a
  caption of its own, which goes right under it; a title and a description go in a column or a band
  sized to what they need, the title close over the text it heads, or the title above the
  photos and the rest below. A suggestion is scored on crop, on how each photo's area matches
  its `weight`, on how much of the page the photos fill, on how few lines their edges make,
  on the fold, and on resolution. Nothing is random: the same content gives the same list.
- **The rules of a suggested layout.** Text starts at the left; nothing is centred, and the
  standard theme centres no style. Lines are straight: a photo that ends on the same line as
  a captioned one stops as much higher, with a caption of its own or without, and a grid
  whose lines run through scores over staggered rows. Photos with captions stay inside the
  margins. Over the fold goes only a large photo with a good part on each page. The list is
  short, four unless more are asked for, with no two alike and none far under the best.

A photo's `weight` in a request is how a person's preference reaches the layout: stars on a
photo, one to five, become weights, and a photo with more gets more of the page. Where the
stars are stored (on the asset, or on the photo where it is placed) is not decided.

A photo marked `whole` is shown uncropped: its slot is cut to the photo's own shape, where
the arrangement put it, and it is never run to the paper's edge.

### A plan for a whole book

`planBook`, at `./plan`, takes a pile of photos and shares them between sections and pages;
`planOps` sets the plan in a book, asking the generator above for each page. It came from
making a real book of a year, some 370 photos, with scripts outside Scribo: this is what
those scripts had to do, moved into the core.

- **What is said about a photo:** `stars` (0 to 5; 0 leaves it out, 5 gives it a page),
  an optional `caption`, any number of `tags`, `whole`, and a `focus`. The time is the
  asset's `takenAt`, as wall-clock time.
- **Sections:** by month; a busy day and the busy days beside it as one; named events;
  and themes, where a tag gathers its photos from the whole year. Dates alone lost a thread
  that ran through the year (work on a house, a hobby): `order: 'mixed'` keeps the book
  chronological and lets the named tags collect theirs.
- **Density:** how many stars a page holds, as `airy`, `normal` or `dense`, or a number of
  pages to aim for. The first book went from 40 pages to 152 to 108 before it was right;
  this is the one dial for that.
- **Shapes:** wide photos before tall ones within a day, since a page of both crops hard;
  no photo alone at the end of a section.
- **Guesses are marked.** A title made from dates has `guessed: true`. The core writes no
  other text: a generic line is worse than none, and an empty text has no slot.

What the plan does not do yet, and where each belongs:

| Wanted | Where |
| --- | --- |
| Texts and locks that survive a new plan: a spread a person has written on is kept as it is, and the rest is planned round it | Core: stable ids for planned spreads, a `locked` mark, and `planOps` that leaves those alone |
| Move a photo to «the page after this one», or by dragging; remove one; choose the cover's photos and the last page's | Core operations (`movePhoto` relative to a place) and the editor |
| One look through a book: the same margins, headings at the same place | Core: the plan choosing among suggestions with the pages before in mind |
| The focus point set by a click | Editor; `focus` is in the model |
| A warning under 300 ppi | Built: `validateBook` with a printer profile, and `minPpi` in a suggestion |
| Raw files (DNG), HEIC and video stills developed at full size, with the colour of the preview, turned as EXIF says | The host (Historia): the core takes pixel sizes and the host hands in files |
| The photos as numbered JPEGs in the book's order, for a printer with a designer of its own | A small export beside the PDF, from `layoutBook` |
| The spine's width from the printer and the number of pages | Built: `PrinterProfile.spineWidth` |
| Suggested texts from dates, places and captions; a page of the year's events | An agent's, through the host; marked as guesses, checked by a person |

Templates are why an agent can make a good book: it chooses «two portraits side by side»,
not coordinates. They also keep the door open for a reader on a narrow screen to lay a spread
out again, since a slot says what it is.

## Semantics

A template says where things are; the roles say what they are. From the roles the core builds
the book as a document, with no positions in it:

```ts
function flowBook(book: Book, options?: { templates?: Template[] }): FlowNode[];

type FlowNode =
  /** A spread with a `title` slot opens a chapter; the spreads up to the next belong to it. */
  | { kind: 'chapter'; id: SpreadId; title: string; children: FlowNode[] }
  | { kind: 'heading'; markdown: string }
  | { kind: 'paragraph'; markdown: string }
  | { kind: 'quote'; markdown: string }
  /** One or more photos and the caption a template ties to them. */
  | { kind: 'figure'; photos: FlowPhoto[]; caption?: string }
  /** Where a page ends, for a page number or a marker. */
  | { kind: 'page-break'; page: number };

function outlineBook(book: Book): { title: string; spread: SpreadId; page: number }[];
```

On the web that becomes:

| In the book | Element |
| --- | --- |
| The book | `<article>`, its title `<h1>` |
| A chapter | `<section>` labelled by its `<h2>` |
| A `heading` slot | `<h3>` |
| A photo, alone or with its caption | `<figure>` with `<img alt>` and `<figcaption>` |
| A `body` slot, a `quote` slot | `<p>`s, `<blockquote>` |
| The outline | `<nav>` with a list of links |

Heading levels are worked out, never stored, so none can be skipped. A book with no `title`
slots is one chapter. A photo with `alt: ''` is drawn with an empty `alt`, so a screen reader
passes it by.

The same tree serves more than the reader:

- **`BookFlow`** draws it as one column: the book on a phone, and for anyone who wants text
  that reflows and scales.
- **`BookView`**, the page view, uses the same elements in the same order and then puts each
  in its place. What a screen reader meets is the document; what the eye meets is the page.
- **`describeBook`** for agents is this tree written as Markdown.
- **Later:** bookmarks and tags in the PDF, and EPUB, both of which want this tree.

One more issue code follows: `caption-without-photo`, a caption whose photo slots are empty.

## Operations

Every change is a plain object, applied by a pure function. The editor's buttons and an
agent's tool calls make the same objects.

```ts
type BookOp =
  | { op: 'setTitle'; title: string }
  | { op: 'setLanguage'; language: string | undefined }
  | { op: 'setFormat'; format: BookFormat }
  | { op: 'setTheme'; theme: Partial<Theme> }
  | { op: 'addAsset'; asset: Asset }
  | { op: 'updateAsset'; asset: AssetId; changes: Partial<Omit<Asset, 'id'>> }
  /** Refused while a slot shows the asset. */
  | { op: 'removeAsset'; asset: AssetId }
  /** Before another spread, or last. */
  | { op: 'addSpread'; spread: Spread; before?: SpreadId }
  | { op: 'removeSpread'; spread: SpreadId }
  | { op: 'moveSpread'; spread: SpreadId; before?: SpreadId }
  /** A template for a whole spread makes it one; one for a side makes it two pages. The cover's sheet and panels likewise. */
  | { op: 'setTemplate'; at: Place; template: TemplateId }
  | { op: 'clearPlace'; at: Place }
  | { op: 'placePhoto'; at: SlotRef; asset: AssetId; focus?: Point; zoom?: number }
  | { op: 'setText'; at: SlotRef; markdown: string; style?: string }
  | { op: 'clearSlot'; at: SlotRef }
  /** A template of the book's own. The same one again changes nothing; one that is set is not removed. */
  | { op: 'addTemplate'; template: Template }
  | { op: 'removeTemplate'; template: TemplateId };

type Place =
  /** `side` is left out for a template across the spread. */
  | { spread: SpreadId; side?: 'left' | 'right' }
  | { page: 'opening' | 'closing' }
  /** 'sheet' is a template across all of the cover. */
  | { cover: 'sheet' | 'front' | 'back' | 'spine' };
type SlotRef = Place & { slot: SlotName };

function applyOp(book: Book, op: BookOp): Book; // throws BookOpError naming the op and why
function applyOps(book: Book, ops: BookOp[]): Book; // all or none
```

What follows from ops being data:

- Undo is the list of books before each op, or inverse ops later.
- A host can log who changed what, person or agent.
- `setTemplate` keeps content where slot names and kinds match, and puts what is left in the
  slots still empty, kind by kind. A photo that finds no slot is still in `assets`, so in the
  tray; a text that finds none is dropped, and undo brings it back.

`applyOp` refuses what cannot be (a slot that does not exist, a photo in a text slot).
What is allowed but unwise is validation's job.

A later helper, built on the ops: `draftBook(assets, format, options)` gives a first book from
a pile of photos (by date, pairing portrait with portrait, a wide photo across a spread). It
is the «make me a book» button and an agent's starting point.

## Validation

```ts
interface Issue {
  severity: 'error' | 'warning' | 'info';
  code: IssueCode;
  at?: SlotRef | Place;
  /** Numbers for the message: the ppi found and wanted, the pages over. */
  data?: Record<string, number | string>;
}

function validateBook(book: Book, options?: { templates?: Template[]; printer?: PrinterProfile }): Issue[];
```

Codes, not sentences: the host writes the words in its languages.

| Code | When |
| --- | --- |
| `missing-asset`, `unknown-template`, `unknown-slot` | The book points at something that is not there. Error. |
| `low-resolution` | A photo's pixels over its printed size fall under the profile's ppi (300 when none is given). Warning, error under half. |
| `focus-in-gutter` | A photo crosses the fold, and the focus point someone gave it is in the fold. A focus nobody set is only the photo's middle, and is no finding. |
| `empty-slot` | A slot with nothing in it. |
| `text-overflow` | The text does not fit its slot at its smallest size (`fitText`'s `overflow`). |
| `unmeasured-face` | The theme names a family with no width table, so its lines are measured as another face's. Warning. |
| `page-count` | Fewer or more pages than the printer takes, or not a multiple it needs. |
| `missing-alt` | A photo with no `alt`. Info: matters to the web reader. |
| `unused-asset`, `repeated-photo` | Info. |

## Layout

```ts
function layoutBook(book: Book, options: {
  templates?: Template[];
  /** Screen: no bleed, clipped at the trim. Print: with bleed. */
  target: 'screen' | 'print';
  /** Typefaces for families Ratio UI has no table for; see below. */
  typefaces?: Record<string, PosterTypeface>;
}): BookLayout;

interface BookLayout {
  pages: PageLayout[];
  cover: CoverLayout;
}

interface CoverLayout {
  /** The whole sheet as cut, and with bleed (and the wrap, for a hardcover). */
  trim: Box;
  bleed: Box;
  /** The three panels on the sheet; the folds are where they meet. */
  back: Box;
  spine: Box;
  front: Box;
  /** In reading order: front, then back. A spine's text item has `turn: 90 | -90`. */
  items: Item[];
}

interface PageLayout {
  number: number;
  spread: SpreadId;
  side: 'left' | 'right';
  /** The page as cut, and with bleed, in millimetres from the trim's top left. */
  trim: Box;
  bleed: Box;
  items: Item[];
}

type Item =
  | {
      kind: 'photo';
      asset: AssetId;
      /** What is seen. */
      clip: Box;
      /** Where the whole photo lies; larger than the clip where it is cropped. */
      image: Box;
      /** Pixels per inch as printed. */
      ppi: number;
      alt?: string;
      /** Items with the same figure are one `<figure>`. */
      figure?: string;
    }
  | { kind: 'text'; box: Box; lines: TextLine[]; style: TextStyle; role: TextRole; figure?: string };
```

As in the score: where a thing goes is decided here, and a renderer only draws. A photo
across the fold becomes two items, one per page, each clipped at the fold, so a renderer that
shows single pages and one that shows spreads use the same layout. Items are in reading order.

### Text and fonts

Decided: the core sets text with `@eventuras/ratio-ui-core/posters`, the code that sets
Ratio UI's posters. Nothing of it is copied or written again here.

```ts
import { fitText, posterTypeface, wrapText } from '@eventuras/ratio-ui-core/posters';

const face = posterTypeface(book.theme.fonts.body); // family, ascent, descent, measure
const font = { size: mm(style.size), weight: style.weight, letterSpacing: style.letterSpacing };
const lines = wrapText(plainText(content.markdown), box.width, font, face.measure);
```

- **Measuring** is from tables of advance widths read from the font files, not in a browser,
  so a server, a browser and the PDF break the same lines. The core breaks them once and both
  renderers draw those lines.
- **Units:** `wrapText` works in whatever unit the size is in. A theme's sizes are points;
  the layout turns them into millimetres and measures in millimetres.
- **Text that shrinks to fit:** a text slot may give its size as `{ max, min }`, and
  `fitText` sets it at the largest size that fits its box. Its `overflow` is the
  `text-overflow` issue, so validation asks the same code that lays the page out.

What follows from using it, to be known before building:

| Limit | What it means here |
| --- | --- |
| A line is one run in one weight | No bold or italic words inside a paragraph on a page. A slot is regular or bold as a whole, by its role. So the slot editor offers no marks yet. |
| Regular and bold only | No italic face in the tables. A quote is set apart by its style, not by italics. |
| Four faces have tables | Source Sans 3, Source Serif 4, Fira Sans, Fira Sans Condensed. Another family is measured as Source Sans 3 and its lines may run short or long, unless the host gives its table (`tableMeasure`) in `typefaces`. `validateBook` warns with `unmeasured-face`. |
| The tables cover Latin with Nordic and Western European letters | Other characters are measured at the average width. |
| No hyphenation, no justification | Lines break at spaces; a word wider than the box is split. Fine for captions, plain for a page of prose. |

Mixed weights in a line, italics and hyphenation are changes to `wrapText`, so they go to
Ratio UI as briefs and reach posters and books together.

### Text and Lexical

Decided: text is edited with a Lexical editor from the start, as a note and a song are.
Lexical is the tool a person writes with; it is never what the core reads.

- **Stored as Markdown.** The slot editor is built on `scribo-core` and writes Markdown, as
  Scribo's editors do. The book holds that string. An agent writes the same string with
  `setText`, with no editor anywhere.
- **The core has its own reader**, for the subset a slot may hold, and loads neither Lexical
  nor its JSON. So validation, layout and the PDF run on a server and in an agent's tool as
  before.
- **One editor at a time.** The surface mounts an editor in the slot being edited, in the
  slot's box, face and size, and the layout's own lines everywhere else. While a text is
  being edited the browser breaks its lines; on leaving the slot the layout's lines are
  drawn. The widths come from the same font files, so the two rarely differ, and a text
  that shrinks to fit is refitted as it is typed.
- **A slot's editor follows its role.** The role gives the element and the style, so a slot
  has no heading or quote blocks of its own: a `heading` slot holds one paragraph, a `body`
  slot several.

What the editor offers grows with what the page can set:

| Step | The slot editor | Waits for |
| --- | --- | --- |
| 1, the first version | Paragraphs and line breaks. No marks, no toolbar. | nothing |
| 2 | Bold, italic and links, with `scribo-react`'s toolbar | `wrapText` setting runs of several weights in a line, and italic faces in the tables: a brief to Ratio UI |
| 3 | Lists in a `body` slot | The same, with indents |
| 4 | A chapter of prose | See below |

Marks that are there before step 2 (an agent wrote `**sea**`, or text was pasted in) are
kept in the book, shown as they are in the flow view, where the browser sets the text, and
set plain on a page, with the issue `marks-not-set` (info). Nothing is thrown away, and the
step to 2 changes no stored book.

**A book with prose** is the fourth step. A note in Los Office is a Lexical document. A
chapter of a book could be such a note, written in the note editor, handed to the book as
Markdown and poured over pages by the book's layout: headings, paragraphs, lists and pictures
in the text, across as many pages as it takes. That needs what this draft leaves out (text
that flows from one frame to the next, page breaks, widows), and it is where a photo book
becomes a book. In the model it is a new kind of spread (`kind: 'flow'`, with a source and a
template for its pages), not a new model: `flowBook`'s tree already has the shape of a
Markdown document.

## Renderers

**`BookView`** (`scribo-book-react/reader`) draws a `BookLayout`: each page a `<section>`
named by its page number, and in it the elements of «Semantics», each placed and scaled to the
width given. Spreads on a wide screen, single pages on a narrower one. Pages turn with the
arrow keys, each spread has an address, and page turns do not animate under
`prefers-reduced-motion`. The pages look as printed: their colours and fonts are the book's
theme, not the site's.

**`BookFlow`** (same entry) draws `flowBook`'s tree as one column of plain elements. It has no
look of its own: it takes the site's typography, colours and dark mode, as any article on the
site does. This is the view for a phone.

Both take `imageUrl(asset, pixelsWide)` from the host and give each `<img>` a `srcset`.

**`renderPdf`** (`scribo-book-pdf`) draws the same layout into a PDF with `target: 'print'`:
one page per page at trim plus bleed, with TrimBox and BleedBox set, fonts embedded, photos
embedded as the JPEGs they are (no recompression). The host hands in `imageBytes(asset)` and
the font files. The cover is a second file: one page, back, spine and front, with marks or
boxes for the two folds where the printer wants them.

Colour is sRGB unless the host asks for CMYK, and then only the text and the paper's colour
are written in CMYK, black as black ink alone. A photo is never converted in this package:
that takes a profile and a colour engine, and is done where the photos are kept, on a server,
which hands in CMYK JPEGs that go in as they are. The host may give an ICC profile, written
into both files as their output intent.

With `standard: 'pdfx4'` the files are written as PDF/X-4, the standard printers ask for
today: the output intent is required, text follows its profile's colours, an RGB photo is
tagged with its profile (sRGB, built in) and left for the printer to convert, every font
must be embedded, and the file carries the standard's metadata. The result says whether the
files `conforms`; one that falls short is made without the claim. No preflight tool has
checked this yet, and a printer's own check has the last word.

## The printer profile

Data the host supplies; Scribo ships none under a printer's name until one is chosen.

```ts
interface PrinterProfile {
  bleed: number;
  safe: number;
  minPpi: number;
  pages: { min: number; max: number; multipleOf: number };
  /** Millimetres of spine for a page count. */
  spineWidth(pages: number): number;
  /** The thinnest spine that takes text. */
  minSpineForText: number;
  /** Extra round the cover for a hardcover's wrap. */
  coverWrap?: number;
}
```

## The editor and Ratio UI

Scribo has not depended on Ratio UI so far: `scribo-react` gives plain elements with
`scribo-` class names and no CSS, and the app dresses them. That works for a toolbar. A book
editor is mostly chrome (a strip of spreads, a tray, pickers, dialogs, menus), and building
that unstyled means building a component library. So the book packages split in two:

- **The surface** (`scribo-book-react/surface`) is one spread that can be edited: slots that
  take focus, a selected slot, drop targets, the focus point and zoom of a photo, and text
  edited in place in a Lexical editor mounted in the slot (see «Text and Lexical»).
  Unstyled, no Ratio UI components. An app with another design system builds its editor on this.
- **The book editor** is the whole editor, and it is Los Office's own, as its note and song
  pages are: Los Office already has Ratio UI. No Scribo package gets Ratio UI's components as
  a dependency. If a second app wants the same editor, it is lifted into a package then.
  - spreads in a strip along the bottom, to add, remove and reorder;
  - the open spread in the middle, on the surface;
  - a tray of photos not yet used; a photo goes into a slot by dragging, or by choosing the
    slot and then the photo, so everything works from the keyboard;
  - a template picker for the page or the spread;
  - a field for each photo's `alt`, beside its caption;
  - a list of `validateBook`'s issues, each leading to its slot.

  It calls `onOp(op)` and is given the book; the host keeps the book, saves it and uploads photos.

Where Ratio UI comes in, and where it does not:

| Part | Look |
| --- | --- |
| The editor's chrome, the reader's controls (page turn, outline, view switch) | Ratio UI components and tokens |
| `BookFlow`, the one-column view | The site's, so Ratio UI's typography where the site uses it |
| The pages themselves, on screen and in print | The book's `theme`, in fixed values: a PDF reads no CSS variables, and a page must not change with the site's dark mode |

### What Ratio UI already has

Checked against `losol/ratio-ui` at `@eventuras/ratio-ui` 2.45.0 and
`@eventuras/ratio-ui-core` 0.11.0 (the core is marked beta):

| Need | In Ratio UI |
| --- | --- |
| A tray of photos to put into slots | `Shelf` with `useShelfSurface` (`@eventuras/ratio-ui/shelf`): a tile goes onto a surface by drag, by tap or from the keyboard, all three equal, with a live region reading out what happened. A slot is a surface; the tray is a shelf of photo tiles. |
| A book theme in fixed values | `resolveTheme` in `ratio-ui-core`: a theme (Bureau, Tabula) as sRGB strings, sizes in points and font names, made for «a renderer without a CSS engine». `bookTheme(resolveTheme(bureau))` in `scribo-book-core` writes them into the book's `theme`. |
| Text measured without a DOM | `tableMeasure`, `wrapText`, `fitText` and the face tables in `ratio-ui-core/posters`, as above. |
| A figure with its caption | `Image` (`core/Image`): `caption` wraps the picture in `<figure>` with `<figcaption>`, `renderer` lets the host draw the picture, `expandable` opens it full size. |
| Headings, quotes, the outline | `Heading`, `Blockquote`, `TableOfContents`, `SectionNav`, `SkipLink`. |
| Adding photos | `FileUpload` (beta): picker and drop zone with previews and progress; the app does the upload. |
| The rest of the chrome | `Dialog`, `Drawer`, `Menu`, `SplitButton`, `Tabs`, `ToggleButtonGroup`, `ActionBar`, `SaveStatus`, `ErrorSummary`, `Pagination`. |

So `BookFlow` takes its elements as a prop:

```tsx
<BookFlow book={book} components={{ figure: RatioFigure, heading: Heading, quote: Blockquote }} />
```

With none given it draws plain `<figure>`, `<h2>` and so on; Los Office hands in a
`components` set made of Ratio UI's.

Not found: a strip of thumbnails to reorder by dragging. Ratio UI reorders in a tree
(`useSortableTree`) and in `RowTable`, not in a row of tiles. That is the one brief for Ratio
UI this draft knows of; until then the strip moves a spread with buttons and the arrow keys.

### A page is nearly a poster

`ratio-ui-core/posters` is the same idea as a page of this book, already built: a template
with named `text` and `image` slots in boxes, content by slot name, `layoutPoster` giving
placed layers, drawn as one SVG, and `posterToBlob` making a PNG of it in the browser.

What a book adds: spreads and a fold, millimetres with bleed and a safe area, slots as
fractions so one template serves every format, a photo's focus and zoom, roles and figures,
operations and validation. What a poster has that this draft lacked: text that shrinks to fit
its box (`size: { max, min }`), and a drawing as SVG, which also answers how an agent sees a
spread without a headless browser.

The book builds on its text setting (see «Text and fonts»). Whether it should build on its
layout too is open question 3.

## For agents

The agent's surface is the core, as functions a host wraps as tools (MCP, HTTP or a CLI):

| Tool | Core function |
| --- | --- |
| Read the book | `describeBook(book)`: the book as Markdown (the tree of «Semantics»), with each slot's address, and the assets not used |
| List what can be done | The templates with their slots; JSON Schema for `Book` and `BookOp`, shipped with the package |
| Change it | `applyOps` |
| Check it | `validateBook` |
| Lay a page out | `suggestLayouts` for content, `suggestFor` for a place as it is, then `suggestionOps` and `applyOps` |
| Lay a whole book out | `planBook` for photos with stars, captions and tags, then `planOps` and `applyOps` |
| See it | A PNG of a spread: the host's, by drawing `BookView` in a headless browser or rasterising the PDF |

An agent that cannot look at the photos still has `alt`, `takenAt`, the pixel sizes and
`meta`, which is enough to order and pair them. One that can look gets them from the host.

Scribo ships the functions and the schemas. The server that exposes them, and who may call
it, are the host's.

## The product

Decided by the owner: the photo book is a Losol product, not a part of Civitas.

| Part | Where | What it does |
| --- | --- | --- |
| The book packages | This repository, `packages/scribo-book-*` | Model, layout, reader, editing surface, PDF |
| Los Office, the app | This repository, moved here from Civitas' `apps/office` | The editor people use: a book is a third kind of document beside notes and songs |
| The host | Historia, on losol.no | Serves Los Office, keeps the books and the photos, knows who is signed in, takes orders for print |
| Signing in | Keycloak, which the site uses | One person, one id: the owner of books and photos |

Civitas stays a host of Los Office for notes and songs, as today, through the same contract
(`los-office:api` and the rest, in the app's `host.ts`). Whether it offers books too is
Civitas' choice later; nothing here depends on it.

### What Los Office already gives a book

| Already there | Used for a book |
| --- | --- |
| The envelope: `schema`, `kind`, `title`, `body`, `revision`, `updatedAt` | `kind: 'book'`, the `Book` as the body. The envelope's title is the title; `Book.title` follows it, as a song's does. |
| Autosave with a revision check, drafts in the browser, «Lagrer …» and «Lagret» | Each op saves as any change does. |
| Sharing and a public link, where the host offers them, and `ReadOnlyDocument` | A shared book is read in `BookView` and `BookFlow`: the web reader of this draft is the page a link opens. |
| Export and «Last ned alt» | A book as JSON, and as PDF. |
| Ratio UI, and words in nb and en | The editor's chrome, and the sentences for `validateBook`'s codes. |

Its move here is the checklist in its own README («Movability»): the folder is copied and
only tooling changes. Here it can use the workspace's packages directly, so a change to the
book core and to the editor is one PR.

### What is new

- **Historia as a host of Los Office.** Today only Civitas' web is one. Historia gets the
  same API for documents (list, read, save with a revision, share), for people signed in
  through Keycloak, and serves the app's build on losol.no.
- **Photos.** `OfficeStore` holds documents as JSON; a book needs files. The store gets a
  second part, for assets: put a file and get an `Asset` back, an address for an asset at a
  width, the original's bytes for the PDF. Historia keeps the files, makes the scaled copies
  and checks who asks.
- **No host, no photos in localStorage.** On its own, Los Office keeps documents in the
  browser's localStorage, which has no room for photos. Books need a host, unless the
  browser's store for them becomes IndexedDB or the origin's private files.
- **A public link opens the photos too.** The link's token reads one document today; for a
  book it must read that document's photos and nothing else.
- **Ordering a printed book.** Historia has products, carts, orders, shipments and Vipps
  (collections of those names and `packages/vipps`; not read closely for this draft). An order
  for a book would carry the two PDFs, made on the server by `scribo-book-pdf`, to the printer.
- **Agents come in through the host.** Los Office is a static page; an agent's tools are
  Historia's API, running the same `scribo-book-core` on the server, as the person signed in.
- **PDF in the browser or on the server.** In the browser first, where the editor is; on the
  server when an agent or an order needs it. `scribo-book-pdf` runs in both.

### Historia as the store for photos

Checked against `losol/historia`, a Payload CMS. Its `media` collection has much of what a book's photos need:

| Has | Where |
| --- | --- |
| Files in S3-compatible storage, scaled with sharp at upload | `plugins.ts` (`s3Storage`), `payload.config.ts` |
| A focal point per picture | `upload.focalPoint` on `media`: the same idea as a slot's `focus`, and a good default for it |
| Title, description, licence, contributors, attribution, collections | `media`'s fields: what `Asset.alt` and a credits page are made of |
| A client that reads a picture with its sizes | `@eventuras/historia-sdk` (`mapImage`) |

What does not fit as it is, so the photos would be a new collection in Historia, not `media`:

- **`media` is public and editors-only.** Anyone may read it, and only admins and site
  editors may add to it. A person's photos are private, and people add their own. So a
  collection of its own, with an owner and no public read.
- **Its sizes are crops.** `square`, `landscape`, `banner` and the rest are cut to a fixed
  shape. A book wants the whole picture at several widths (say 480, 960, 1920) and the
  original untouched for print.
- **The CMS is the editors' room.** People's own photos among a site's editorial pictures would be
  in the way, in the admin and in backups; a collection apart, hidden from editors, at least.

On cropping: the book needs none done by the store. A slot's `focus` and `zoom` become a clip
box and an image box in the layout; the browser crops with CSS and the PDF clips the
original. A crop made on the server is a later saving (a smaller print file), not a need.

The model does not change either way: an asset has an id and no address, and
`Asset.meta` can carry Historia's id. What Historia needs is a brief for that repository.

What that brief would ask for, as far as this draft has thought it through:

- **A library per person.** Each photo has an owner (the person's id in Keycloak) and may be in albums of that owner. It outlives a
  book: the same photo can be in two books and a note.
- **Two kinds of sharing, kept apart.** A shared book must show its photos, so whoever may
  read a book may read the photos in it, with nothing for the owner to do. Sharing an album,
  so that others may put its photos in books of their own, is the owner's choice.
- **Grants.** A grant is to a person, to a group or to a link's token. Whether Historia has
  groups of people of its own (a family, a club), or takes them from Keycloak, is for the brief.
- **A limit per person**, in bytes of originals, with a default for the site and a value per
  person (a membership could raise it). Also a largest file and a largest picture in pixels,
  and the kinds of file taken. Over the limit an upload is refused with a code; nothing is
  removed. A shared photo counts for its owner only.
- **Private files stay private.** No public address in the bucket: a file is read through
  Historia's access check or a short-lived signed address. Scaled copies carry no position
  from the camera's EXIF.
- **Removal.** A photo in use in a book is not silently gone: removing it says where it is
  used. A person can take all of theirs out, and have all of theirs removed.

Historia takes the packages from npm, so what its server uses (the core, the PDF) is
released before Historia can use it.

## Phases

1. **Core, no text layout:** model, ops, validation, templates, roles and `flowBook`, layout of photos. Tests only.
2. **Reader:** `BookFlow` first (it needs no layout of text), then `BookView`, with a sample book on the demo site.
3. **Text:** the Markdown reader, text slots set with `wrapText` and `fitText`, `text-overflow`, `unmeasured-face`, `marks-not-set`.
4. **PDF:** inside pages, then the cover with a spine.
5. **Editor:** the surface in Scribo; the editor round it in Los Office.
6. **Agent surface:** `describeBook`, the schemas, `draftBook`.

Each phase is a PR with a changeset; the first three publish nothing a printer sees, so they
can ship as `0.x` and change freely.

Beside them: Los Office moved into this repository (before phase 5, and it can be first),
and in Historia the host API for documents, the photo library with its limit, and later orders.

## Open questions

1. **Which printer?** It sets the formats, the bleed, the page counts, the spine, and whether
   sRGB PDF is enough. Best answered before phase 4, and it may move work into or out of
   `scribo-book-pdf`.
2. **Is `pdf-lib` enough?** So far, yes: it sets the page boxes, embeds fonts as subsets and
   JPEGs as they are (CMYK ones too), and its low-level API writes the output intent, the
   photos' profiles and the metadata PDF/X-4 asks for. It has had no release since 2021, it
   always writes a 1.7 header (put right after saving), and its subsetter fails on WOFF2. The
   PDF/X-4 files are to be checked in a preflight tool and against the printer's requirements.
3. **Decided: the core depends on `@eventuras/ratio-ui-core`** and sets text with its
   `wrapText` and `fitText`. Still open beside it: whether a page should one day be laid out
   by `layoutPoster` itself, extended in Ratio UI, so posters and pages are one thing.
4. **Decided: free placement is a template of the book's own,** stored in `book.templates` and
   made on the grid or by `suggestLayouts`. Still open: whether an editor lets a person drag a
   slot's edges, which would write such a template.
5. **Decided: the packages are `@eventuras/scribo-book-*`, in this repository,** beside Los Office,
   which moves here. Lexical is in the editing surface only.
6. **Decided: Historia is the host,** for accounts (Keycloak), books, photos with a limit per
   person, sharing and orders. Open beside it: what Los Office does about books with no host.
   Civitas and losol.no are in the same Keycloak realm, so a person is one person in both.
7. **Chapters:** the draft derives them from `title` slots. If a book needs chapters with no
   title page, they become a field of their own on the spread.
