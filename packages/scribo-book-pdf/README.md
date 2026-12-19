# @eventuras/scribo-book-pdf

A print file for the books of [`@eventuras/scribo-book-core`](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/README.md): the inside pages as one PDF and the cover as another, drawn from the core's layout. The same code runs in a browser and on a server; there is no DOM in it.

**Early.** This is the fourth part of a larger design, in [`docs/spec.md`](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/docs/spec.md). It writes PDF/X-4 on request, but has not been through a printer's preflight yet. Pin a version.

```bash
pnpm add @eventuras/scribo-book-pdf @eventuras/scribo-book-core
```

## A book as two files

```ts
import { renderPdf } from "@eventuras/scribo-book-pdf";

const { inside, cover, warnings } = await renderPdf(book, {
  printer,                                   // the spine's width, the bleed, the wrap
  imageBytes: (asset) => readPhoto(asset),   // a JPEG or a PNG, or nothing
  fonts: {
    "Source Serif 4": { regular: serif, bold: serifBold },
    "Source Sans 3": { regular: sans, bold: sansBold },
  },
});
```

`inside` and `cover` are `Uint8Array`s, ready to save or send.

- **The inside** has one PDF page for each page of the book, blank ones too, in reading order. A page is its trim plus bleed: the MediaBox and the BleedBox are the paper, the TrimBox is the page as cut. A page has bleed on its three outer edges and none at the fold, so a left-hand page and a right-hand page have their trim at different places on the paper.
- **The cover** is one page: back, spine and front side by side, with bleed (and the printer's wrap) all round. `foldMarks: true` draws a short line in the bleed at each fold, above and below.

Where things go is not decided here. The package calls the core's `layoutBook` with `target: 'print'` and draws each photo and each line of text at the place it gives, so the print breaks the same lines as the reader on screen. `printer`, `templates` and `typefaces` are passed on to it.

## Photos

`imageBytes(asset)` hands in a photo's file, at once or as a promise. Each photo is asked for once and put in each file once, however many pages show it.

- A **JPEG** goes in as the file it is: no decoding, no recompression. A grey, an RGB and a CMYK JPEG are each kept as they are.
- A **PNG** is taken too, and stored losslessly.
- Any other file (WebP, HEIC, AVIF) is left out, with a warning. Convert it first.
- A file must be **upright**: EXIF orientation is not read. A file in another shape than the book has for the photo is drawn stretched, with a warning.

How many pixels a photo needs is the core's question: `validateBook` warns of a photo under the printer's `minPpi`.

## Fonts

`fonts` holds font files by family name, as the book's theme names its two families: TrueType or OpenType, as `.ttf`, `.otf` or `.woff`. Each is embedded as a subset. A WOFF2 file is not taken: the subsetter fails on its accented letters, so unpack it first.

A family with no file, or with one that cannot be read, is drawn in Helvetica or Times, which a PDF reader has and the file does not, and the lines, measured for the real face, may then run short or long. A printer will not take that file; the warning says which family. Bold text with no `bold` file is drawn in the regular face. A character the font has no glyph for becomes a question mark.

## Colour

Colour is sRGB unless asked otherwise, which the printers of photo books mostly take, converting to their own press themselves.

`colour: 'cmyk'` writes the text and the paper's colour in CMYK. Black and greys become black ink alone, which keeps small text sharp on a press. Another colour is converted by arithmetic, with no profile, and is a rough match: give the printer's numbers for it in `inks`.

```ts
await renderPdf(book, {
  ...options,
  colour: "cmyk",
  inks: { "#f4efe6": [0, 0.02, 0.06, 0.04] },   // cyan, magenta, yellow, black: 0–1
  outputIntent: { profile: fogra39, name: "FOGRA39" },
});
```

**A photo's pixels are never converted here.** Turning a photo into a press's CMYK takes an ICC profile and a colour engine, which belongs on a server (libvips and sharp do it). Hand the converted JPEGs to `imageBytes` and they stay CMYK. An RGB photo in a CMYK file gets a warning and is left for the printer to convert.

`outputIntent` writes an ICC profile and its name into both files as their output intent: the condition they are made for.

## PDF/X-4

PDF/X is the standard for a file handed to a printer. PDF/X-4 is the one printers ask for today: unlike the older PDF/X-1a it does not want everything in CMYK, and takes an RGB photo as long as the file says which RGB.

```ts
const { inside, cover, conforms, warnings } = await renderPdf(book, {
  ...options,
  standard: "pdfx4",
  outputIntent: { profile: pressProfile, name: "PSO Coated v3" },
});
```

With `standard: 'pdfx4'`:

- **The output intent is required**, as an RGB or a CMYK profile: the press's own, or sRGB for a printer that takes sRGB.
- **Text and the paper's colour follow the profile**: CMYK for a CMYK profile, RGB for an RGB one. `colour` is not asked; where it says otherwise there is a `colour-mismatch` warning.
- **An RGB photo is tagged with its profile**: sRGB, built in, or `rgbProfile` where the photos are in another. Its pixels are untouched; the printer converts them. A CMYK photo is taken to be in the press's own colours, which holds only in a file with a CMYK output intent.
- **Every font must be embedded**: a family drawn in Helvetica or Times breaks the standard.
- The file is written as PDF 1.6, with an identifier, `Trapped` and metadata that says it is PDF/X-4.

`conforms` is true when both files have all of this. A file that falls short is still made, without the line that says it is PDF/X-4, and each warning that kept it from the standard has `breaksStandard: true`.

**`conforms` is not a preflight.** It says the package wrote what it knows the standard asks; it has not been checked by a preflight tool. Run the files through the printer's own check, or Acrobat's, before trusting them. A profile's content is not inspected either: only its header is read.

## Warnings

The files are always made. `warnings` says what they lack; each has a `code`, a `message` for a person, and the `asset` or `family` it is about.

| Code | What |
| --- | --- |
| `missing-image` | No file for a photo; its place is empty. |
| `unsupported-image` | A file that is neither a JPEG nor a PNG; its place is empty. |
| `image-shape` | A file in another shape than the book's photo: not upright, or the wrong file. |
| `rgb-image` | An RGB photo in a file whose text is CMYK. |
| `missing-font` | No font file for a family; a standard font stands in, not embedded. |
| `unsupported-font` | A font file that could not be read, WOFF2 among them; a standard font stands in. |
| `missing-bold` | No bold file; the regular face stands in. |
| `missing-glyph` | Characters the font cannot draw. |
| `bad-profile` | The output intent is not an ICC profile for RGB, CMYK or grey, and was left out. |
| `no-output-intent` | PDF/X-4 was asked for with no output intent. |
| `colour-mismatch` | With PDF/X-4: `colour` asks for other colours than the profile's; the profile's are written. |
| `cmyk-image` | With PDF/X-4: a CMYK photo in a file made for RGB. |

## What is not here yet

Marks in a text (bold, italic, links) are not set: a text is drawn in one weight, as on screen. There are no bookmarks, no tags for accessibility and no crop marks; a printer that wants crop marks adds them from the TrimBox. The files are the same bytes for the same book, options and `created` date.

## License

[MIT](./LICENSE.md)
