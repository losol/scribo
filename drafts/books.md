# Books in Scribo: a draft

A draft for discussion, not a decision. Nothing here is built. It lives in `drafts/`, outside
the globs of `docs.config.ts`, so it is not on the docs site.

## What it is

An editor for books made of pages, photo books first: a person or an AI agent puts photos and
short texts on spreads, and the same book is read on the web and sent to a printer as PDF.

It follows the shape written music already has in Scribo: a model in plain TypeScript with a
layout that places everything (`@eventuras/scribo-music-core/score`), and renderers that only
draw (`@eventuras/scribo-notation/react`). A book is not flowing text, so it is not a Lexical
document. Lexical is used only where a person edits the text of one frame.

### Goals

- One stored book gives both the web reader and the print file, and the two agree.
- Everything the editor can do, an agent can do, through the same operations.
- A book made without care still looks right: templates, not free coordinates.
- Scribo keeps no files. Photos, storage, accounts and ordering are the host's.

### Not in the first version

- Free placement of frames, rotation, stickers, backgrounds, page numbers.
- Long flowing text across pages (a novel). The model leaves room for it; the layout does not do it.
- CMYK conversion, and talking to any printer's API.
- Editing by several people at once.

## Packages

| Package | What it is | Depends on |
| --- | --- | --- |
| `@eventuras/scribo-book-core` | The book model, the operations on it, validation, templates and the layout in millimetres. Plain TypeScript: no React, no Lexical, no DOM. | nothing |
| `@eventuras/scribo-book-react` | `BookView` at `./reader`, which draws a layout and loads no Lexical, and `BookEditor` at `./editor`. | book-core, scribo-core and scribo-react (editor only) |
| `@eventuras/scribo-book-pdf` | A layout in, PDF bytes out: the inside pages as one file and the cover as another. | book-core, a PDF writer (`pdf-lib` is the candidate) |

`scribo-book-core` runs in a browser, on a server and in an agent's tool, which is what makes
the agent side cheap: an agent's tool is a thin wrapper round functions that already exist.

Subpaths of the core, for the same reason as `./score` and `./song`: `./book` (model,
operations, validation), `./templates` and `./layout`. A server that only validates loads no
layout code.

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
  /** Reading order. The first spread has only a right page, the last only a left. */
  spreads: Spread[];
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
  fonts: { heading: string; body: string };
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
  /** What the picture shows, for a reader who cannot see it and for an agent. */
  alt?: string;
  takenAt?: string; // ISO 8601
  /** The host's own: a file name, a place, people. Scribo passes it on untouched. */
  meta?: Record<string, unknown>;
}
```

Points to note:

- **Spreads, not pages**, because a photo book is composed by the spread and a picture may
  cross the fold. Pages fall out of spreads: `2 × spreads − 2`.
- **An asset has no URL.** The host resolves an id to a URL or to bytes, at the size asked
  for. The same book then works in the browser (a scaled image), in the PDF (the original)
  and in a test (nothing).
- **Text is Markdown**, the form the rest of Scribo keeps text in, limited to inline marks
  (bold, italic, links) and line breaks. The core has a small parser for that subset, so the
  reader and the PDF need no Lexical.
- **The stored form is JSON** of this model, with `version` for later changes. A short text
  format, as the score has, is not needed to store a book; `describeBook` below gives a
  readable outline.

### The cover

```ts
interface Cover {
  front: PageFill;
  back?: PageFill;
  /** Text along the spine; left out where the book is too thin for one. */
  spine?: { markdown: string };
}
```

The cover is laid out as one sheet: back, spine, front. The spine's width comes from the page
count and the paper, which only the printer knows, so it is in the printer profile.

## Templates

A template is data: named slots, each a box given as fractions of the page (or of the spread).

```ts
interface Template {
  id: TemplateId;
  scope: 'page' | 'spread';
  slots: SlotSpec[];
}

interface SlotSpec {
  name: SlotName;
  kind: 'photo' | 'text';
  /** Fractions of the area inside the margins, unless an edge is listed in `bleeds`. */
  box: { x: number; y: number; width: number; height: number };
  /** Edges where the box runs to the paper's edge and on into the bleed. */
  bleeds?: ('top' | 'right' | 'bottom' | 'left')[];
  /** For a text slot: the theme's text style when the content names none. */
  style?: string;
}
```

Since boxes are fractions, one template serves every format, and the theme's `gap` and the
format's margins are applied by the layout, not written into each template.

A first set, about ten: `full-bleed`, `photo` (with margins), `photo-caption`, `two-up`,
`two-stacked`, `three-up`, `grid-4`, `text`, `title`, and for a spread `spread-full` and
`spread-photo-text`. An app can hand in more; the core's are a default, not a closed list.

Templates are why an agent can make a good book: it chooses «two portraits side by side»,
not coordinates. They also keep the door open for a reader on a narrow screen to lay a spread
out again, since a slot says what it is.

## Operations

Every change is a plain object, applied by a pure function. The editor's buttons and an
agent's tool calls make the same objects.

```ts
type BookOp =
  | { op: 'setTitle'; title: string }
  | { op: 'setFormat'; format: BookFormat }
  | { op: 'setTheme'; theme: Partial<Theme> }
  | { op: 'addAsset'; asset: Asset }
  | { op: 'removeAsset'; asset: AssetId }
  | { op: 'addSpread'; spread: Spread; after?: SpreadId }
  | { op: 'removeSpread'; spread: SpreadId }
  | { op: 'moveSpread'; spread: SpreadId; after?: SpreadId }
  | { op: 'setTemplate'; at: Place; template: TemplateId }
  | { op: 'placePhoto'; at: SlotRef; asset: AssetId; focus?: Point; zoom?: number }
  | { op: 'setText'; at: SlotRef; markdown: string; style?: string }
  | { op: 'clearSlot'; at: SlotRef };

/** `side` is left out for a spread-wide template; 'front' and 'back' are the cover. */
type Place = { spread: SpreadId; side?: 'left' | 'right' } | { cover: 'front' | 'back' };
type SlotRef = Place & { slot: SlotName };

function applyOp(book: Book, op: BookOp): Book; // throws BookOpError naming the op and why
function applyOps(book: Book, ops: BookOp[]): Book; // all or none
```

What follows from ops being data:

- Undo is the list of books before each op, or inverse ops later.
- A host can log who changed what, person or agent.
- `setTemplate` keeps content where slot names and kinds match and returns the rest to the
  tray (an asset stays in `assets` when no slot shows it), so changing a template loses nothing.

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
| `focus-in-gutter` | A photo crosses the fold and its focus point is in the fold. |
| `empty-slot` | A slot with nothing in it. |
| `text-overflow` | The text does not fit its slot (needs the layout, so needs fonts). |
| `page-count` | Fewer or more pages than the printer takes, or not a multiple it needs. |
| `missing-alt` | A photo with no `alt`. Info: matters to the web reader. |
| `unused-asset`, `repeated-photo` | Info. |

## Layout

```ts
function layoutBook(book: Book, options: {
  templates?: Template[];
  /** Screen: no bleed, clipped at the trim. Print: with bleed. */
  target: 'screen' | 'print';
  fonts: FontMetrics; // see below
}): BookLayout;

interface BookLayout {
  pages: PageLayout[];
  cover: CoverLayout;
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
    }
  | { kind: 'text'; box: Box; lines: TextLine[]; style: TextStyle };
```

As in the score: where a thing goes is decided here, and a renderer only draws. A photo
across the fold becomes two items, one per page, each clipped at the fold, so a renderer that
shows single pages and one that shows spreads use the same layout.

### Text and fonts

The one hard part of «plain TypeScript, no DOM» is text: breaking lines needs glyph widths.
The layout takes them in:

```ts
interface FontMetrics {
  /** The width of a run of text at size 1, for a font name and weight. */
  advance(text: string, font: string, weight: number): number;
  ascent(font: string): number;
  descent(font: string): number;
}
```

The core breaks the lines once, and both renderers draw those lines, so a caption does not
wrap differently on the web and in print. The host makes `FontMetrics` from the font files it
uses (in the browser with canvas, on a server with a font library). Photo books have little
text; this is good enough for captions and a page of prose, not for typography.

## Renderers

**`BookView`** (`scribo-book-react/reader`) draws a `BookLayout` as HTML: an absolutely
placed box per item, scaled to the width it is given. Spreads on a wide screen, single pages
on a narrow one. For people: captions are real text, photos have their `alt`, pages turn with
the arrow keys and are in reading order for a screen reader, each spread has an address, and
page turns do not animate under `prefers-reduced-motion`. The host hands in
`imageUrl(asset, pixelsWide)`.

**`renderPdf`** (`scribo-book-pdf`) draws the same layout into a PDF with `target: 'print'`:
one page per page at trim plus bleed, with TrimBox and BleedBox set, fonts embedded, photos
embedded as the JPEGs they are (no recompression). The host hands in `imageBytes(asset)` and
the font files. The cover is a second file: one page, back, spine and front.

Colour is sRGB in the first version. Whether a printer wants PDF/X, an output intent or CMYK
decides how much more this package must do, and is the first open question below.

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
  /** Extra round the cover for a hardcover's wrap. */
  coverWrap?: number;
}
```

## The editor

`BookEditor` (`scribo-book-react/editor`) is thin, because the core does the work:

- spreads in a strip along the bottom, to add, remove and reorder;
- the open spread in the middle, drawn by the same code as the reader;
- a tray of photos not yet used; a photo goes into a slot by dragging, or by choosing the
  slot and then the photo, so everything works from the keyboard;
- a template picker for the page or the spread;
- crop by moving the focus point and a zoom slider;
- text edited in place with an editor built on `scribo-core` (inline marks only), stored as Markdown;
- a list of `validateBook`'s issues, each leading to its slot.

It calls `onOp(op)` and is given the book; the host keeps the book, saves it and uploads photos.

## For agents

The agent's surface is the core, as functions a host wraps as tools (MCP, HTTP or a CLI):

| Tool | Core function |
| --- | --- |
| Read the book | `describeBook(book)`: an outline in text, spread by spread, with each slot's content, and the assets not used |
| List what can be done | The templates with their slots; JSON Schema for `Book` and `BookOp`, shipped with the package |
| Change it | `applyOps` |
| Check it | `validateBook` |
| See it | A PNG of a spread: the host's, by drawing `BookView` in a headless browser or rasterising the PDF |

An agent that cannot look at the photos still has `alt`, `takenAt`, the pixel sizes and
`meta`, which is enough to order and pair them. One that can look gets them from the host.

Scribo ships the functions and the schemas. The server that exposes them, and who may call
it, are the host's.

## What the host does

Stores the book (JSON) and the photos, makes scaled copies, resolves asset ids, supplies
fonts and the printer profile, shares a book for reading, sends the PDFs to a printer, and
exposes the agent tools with its own access rules. In Civitas this would sit beside Los
Office's documents (`apps/web/app/features/office`), as a third shelf or as an app of its own.

## Phases

1. **Core, no text layout:** model, ops, validation, templates, layout of photos. Tests only.
2. **Reader:** `BookView`, with a sample book on the demo site.
3. **Text:** the Markdown subset, `FontMetrics`, line breaking, `text-overflow`.
4. **PDF:** inside pages, then the cover with a spine.
5. **Editor.**
6. **Agent surface:** `describeBook`, the schemas, `draftBook`.

Each phase is a PR with a changeset; the first three publish nothing a printer sees, so they
can ship as `0.x` and change freely.

## Open questions

1. **Which printer?** It sets the formats, the bleed, the page counts, the spine, and whether
   sRGB PDF is enough. Best answered before phase 4, and it may move work into or out of
   `scribo-book-pdf`.
2. **Is `pdf-lib` enough?** It sets the page boxes and embeds fonts and JPEGs; PDF/X and an
   output intent would need its low-level API or another writer. To be checked against the
   printer's requirements.
3. **Font metrics from the host, or font files read in the core?** The draft says the host,
   to keep the core free of dependencies.
4. **Free placement:** one more template kind later («custom», with boxes stored in the
   spread), or never?
5. **Names:** `scribo-book-*`, or `scribo-photobook-*` if books of prose are not coming.
6. **A narrow screen:** scale the spread, show pages singly, or lay the slots out again in one
   column? The draft says singly; the third is possible because slots say what they are.
