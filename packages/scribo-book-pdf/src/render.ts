// A book as the two files a printer takes: the inside pages, and the cover as
// one sheet. Nothing is decided here: the core's layout says where each photo
// and each line of text goes, in millimetres, and this draws it in points.

import type { AssetId, Book, Box } from '@eventuras/scribo-book-core/book';
import {
  type CoverLayout,
  type Item,
  layoutBook,
  type PageLayout,
  type PhotoItem,
  type PrinterProfile,
  type TextItem,
  type Typefaces,
} from '@eventuras/scribo-book-core/layout';
import type { Template } from '@eventuras/scribo-book-core/templates';
import fontkit from '@pdf-lib/fontkit';
import {
  type Color,
  clip,
  cmyk,
  degrees,
  endPath,
  PDFDocument,
  type PDFFont,
  type PDFImage,
  PDFName,
  type PDFPage,
  PDFRawStream,
  type PDFRef,
  PDFString,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { type Cmyk, hexKey, naiveCmyk, parseHex } from './colour.js';
import { imageInfo, profileChannels } from './image-info.js';
import { srgbProfile } from './srgb-profile.js';
import { asVersion16, writeStandard } from './standard.js';

/** Points per millimetre. */
const PT = 72 / 25.4;

/** The files of one family: TrueType or OpenType, as `.ttf`, `.otf` or `.woff`. Not WOFF2. */
export interface FontFiles {
  regular: Uint8Array;
  /** Without it, bold text is drawn in the regular face, with a warning. */
  bold?: Uint8Array;
}

/** The condition the file is made for, written into it as its output intent. */
export interface OutputIntent {
  /** An ICC profile: the printer's, or sRGB. */
  profile: Uint8Array;
  /** The condition's name, as the printer gives it: `FOGRA39`, `sRGB IEC61966-2.1`. */
  name: string;
  /** A line about it for a person to read. */
  info?: string;
}

export interface RenderPdfOptions {
  /**
   * A photo's file: a JPEG, put in as it is, or a PNG. It must be upright
   * (EXIF orientation is not read) and in the colours wanted on paper: a
   * CMYK JPEG stays CMYK. Nothing is drawn for a photo with no file.
   */
  imageBytes(asset: AssetId): Uint8Array | undefined | Promise<Uint8Array | undefined>;
  /**
   * Font files by family name, as the theme names them. A family with no
   * file, or one that cannot be read, is drawn in Helvetica or Times, with a
   * warning, and its lines may then run short or long.
   */
  fonts?: Readonly<Record<string, FontFiles>>;
  /**
   * What the text and the paper's colour are written in. `cmyk` makes black
   * text black ink alone. Photos are not converted either way.
   */
  colour?: 'srgb' | 'cmyk';
  /**
   * With `colour: 'cmyk'`: the printer's numbers for a colour of the theme,
   * by its hex. A colour not listed is converted by arithmetic, with no
   * profile, which is exact for black, white and greys only.
   */
  inks?: Readonly<Record<string, Cmyk>>;
  outputIntent?: OutputIntent;
  /**
   * `pdfx4` makes the files PDF/X-4, the standard printers ask for today. It
   * needs an `outputIntent` and a font file for every family. Text and the
   * paper's colour are then written in the profile's colours (CMYK for a
   * CMYK profile, whatever `colour` says), and an RGB photo is tagged with
   * `rgbProfile`. `conforms` in the result says whether the files made it.
   */
  standard?: 'pdfx4';
  /** With `standard`: the profile the RGB photos are in. sRGB when not given. */
  rgbProfile?: Uint8Array;
  /** Short lines in the cover's bleed where it folds, each side of the spine. */
  foldMarks?: boolean;
  /** Gives the spine its width, and the cover its wrap. */
  printer?: PrinterProfile;
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** The faces the layout measures with, as for `layoutBook`. */
  typefaces?: Typefaces;
  /** The files' creation date. Now, when not given. */
  created?: Date;
}

export type PdfWarningCode =
  | 'missing-image'
  | 'unsupported-image'
  | 'image-shape'
  | 'rgb-image'
  | 'missing-font'
  | 'unsupported-font'
  | 'missing-bold'
  | 'missing-glyph'
  | 'bad-profile'
  | 'no-output-intent'
  | 'colour-mismatch'
  | 'cmyk-image';

/** Something the files do not have as the book asked. They are still made. */
export interface PdfWarning {
  code: PdfWarningCode;
  message: string;
  asset?: AssetId;
  family?: string;
  /** With `standard`: this is why a file is not what was asked for. */
  breaksStandard?: true;
}

export interface RenderedPdf {
  /** Every inside page, one PDF page each, at trim plus bleed. */
  inside: Uint8Array;
  /** One page: back, spine and front. */
  cover: Uint8Array;
  warnings: PdfWarning[];
  /**
   * Only with `standard`: true when both files are written as that standard
   * and nothing this package knows of breaks it. A file that falls short is
   * still made, without the line that says it conforms. This is no
   * preflight: a printer's tool has the last word.
   */
  conforms?: boolean;
}

/**
 * Draws a book for print. Each page is its trim plus bleed, with TrimBox and
 * BleedBox set; fonts are embedded as subsets; photos go in as the files
 * they are, with no recompression.
 */
export async function renderPdf(book: Book, options: RenderPdfOptions): Promise<RenderedPdf> {
  const layout = layoutBook(book, {
    target: 'print',
    ...(options.templates ? { templates: options.templates } : {}),
    ...(options.printer ? { printer: options.printer } : {}),
    ...(options.typefaces ? { typefaces: options.typefaces } : {}),
  });
  const shared = new Shared(book, options);
  const inside = await shared.file(layout.pages, book.title);
  const cover = await shared.file([layout.cover], `${book.title} (cover)`);
  return {
    inside: inside.bytes,
    cover: cover.bytes,
    warnings: shared.warnings,
    ...(shared.pdfx ? { conforms: inside.conforms && cover.conforms } : {}),
  };
}

type Sheet = PageLayout | CoverLayout;

/** What both files share: the photos' bytes, fetched once, and the warnings. */
class Shared {
  readonly warnings: PdfWarning[] = [];
  private readonly warned = new Set<string>();
  private readonly bytes = new Map<AssetId, Promise<Uint8Array | undefined>>();
  private readonly inks = new Map<string, Cmyk>();

  constructor(
    readonly book: Book,
    readonly options: RenderPdfOptions
  ) {
    for (const [hex, ink] of Object.entries(options.inks ?? {})) this.inks.set(hexKey(hex), ink);
    this.pdfx = options.standard === 'pdfx4';
    this.intent = options.outputIntent ? profileChannels(options.outputIntent.profile) : undefined;
    // PDF/X-4 takes text in the colours of the profile the file is made for.
    const profiled = this.pdfx
      ? this.intent === 4
        ? 'cmyk'
        : this.intent === 3
          ? 'srgb'
          : undefined
      : undefined;
    this.mode = profiled ?? options.colour ?? 'srgb';
    if (profiled && options.colour && options.colour !== profiled) {
      this.warn({
        code: 'colour-mismatch',
        message: `Text is written in ${profiled === 'cmyk' ? 'CMYK' : 'RGB'}, as the output intent's profile is, not as \`colour\` asks: PDF/X-4 takes the profile's.`,
      });
    }
  }

  readonly pdfx: boolean;
  /** How many channels the output intent's profile has; undefined with none, or one that is no profile. */
  readonly intent: 1 | 3 | 4 | undefined;
  /** What text and the paper's colour are written in. */
  readonly mode: 'srgb' | 'cmyk';

  warn(warning: PdfWarning) {
    const key = `${warning.code}:${warning.asset ?? ''}:${warning.family ?? ''}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    this.warnings.push(warning);
  }

  imageBytes(asset: AssetId): Promise<Uint8Array | undefined> {
    let bytes = this.bytes.get(asset);
    if (!bytes) {
      bytes = Promise.resolve(this.options.imageBytes(asset));
      this.bytes.set(asset, bytes);
    }
    return bytes;
  }

  colour(hex: string): Color {
    const [r, g, b] = parseHex(hex);
    if (this.mode !== 'cmyk') return rgb(r, g, b);
    const [c, m, y, k] = this.inks.get(hexKey(hex)) ?? naiveCmyk([r, g, b]);
    return cmyk(c, m, y, k);
  }

  async file(
    sheets: readonly Sheet[],
    title: string
  ): Promise<{ bytes: Uint8Array; conforms: boolean }> {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    doc.setTitle(title);
    doc.setProducer('Scribo');
    doc.setCreator('Scribo');
    if (this.book.language) doc.setLanguage(this.book.language);
    const created = this.options.created ?? new Date();
    doc.setCreationDate(created);
    doc.setModificationDate(created);

    const file = new FileDrawing(this, doc);
    this.writeIntent(doc, file);
    for (const sheet of sheets) await file.sheet(sheet);
    if (this.pdfx) writeStandard(doc, { title, created, claim: file.conforms });
    const bytes = await doc.save();
    return { bytes: this.pdfx ? asVersion16(bytes) : bytes, conforms: file.conforms };
  }

  private writeIntent(doc: PDFDocument, file: FileDrawing) {
    const intent = this.options.outputIntent;
    if (!intent) {
      if (this.pdfx) {
        file.warn(
          {
            code: 'no-output-intent',
            message: 'PDF/X-4 needs an output intent: the ICC profile of the press, or sRGB.',
          },
          true
        );
      }
      return;
    }
    const channels = this.intent;
    if (!channels) {
      file.warn(
        {
          code: 'bad-profile',
          message:
            'The output intent is not an ICC profile for RGB, CMYK or grey, and was left out.',
        },
        true
      );
      return;
    }
    if (this.pdfx && channels === 1) {
      file.warn(
        {
          code: 'bad-profile',
          message:
            'The output intent is a grey profile; for PDF/X-4 this package takes RGB or CMYK.',
        },
        true
      );
    }
    const profile = doc.context.register(doc.context.flateStream(intent.profile, { N: channels }));
    const dict = doc.context.obj({
      Type: 'OutputIntent',
      S: 'GTS_PDFX',
      OutputConditionIdentifier: PDFString.of(intent.name),
      Info: PDFString.of(intent.info ?? intent.name),
      DestOutputProfile: profile,
    });
    doc.catalog.set(PDFName.of('OutputIntents'), doc.context.obj([doc.context.register(dict)]));
  }
}

/** A font as embedded, and the characters it has. */
interface Face {
  font: PDFFont;
  has: Set<number>;
}

/** One file as it is drawn: its own embedded photos and fonts. */
class FileDrawing {
  private readonly images = new Map<AssetId, Promise<PDFImage | undefined>>();
  private readonly faces = new Map<string, Promise<Face>>();
  private rgbProfile: PDFRef | undefined;
  /** False once something keeps the file from the standard asked for. */
  conforms = true;

  /** A warning; with `breaks`, one that keeps the file from the standard asked for. */
  warn(warning: PdfWarning, breaks = false) {
    if (breaks && this.shared.pdfx) {
      this.conforms = false;
      this.shared.warn({ ...warning, breaksStandard: true });
    } else this.shared.warn(warning);
  }

  constructor(
    private readonly shared: Shared,
    private readonly doc: PDFDocument
  ) {}

  async sheet(sheet: Sheet) {
    const paper = sheet.bleed;
    const page = this.doc.addPage([paper.width * PT, paper.height * PT]);
    // Millimetres from the trim's top left, to points from the paper's bottom left.
    const at = (x: number, y: number) => ({
      x: (x - paper.x) * PT,
      y: (paper.y + paper.height - y) * PT,
    });
    const corner = at(sheet.trim.x, sheet.trim.y + sheet.trim.height);
    page.setBleedBox(0, 0, paper.width * PT, paper.height * PT);
    page.setTrimBox(corner.x, corner.y, sheet.trim.width * PT, sheet.trim.height * PT);

    const { background } = this.shared.book.theme;
    if (hexKey(background) !== '#ffffff') {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: paper.width * PT,
        height: paper.height * PT,
        color: this.shared.colour(background),
      });
    }

    // Photos first, so a text on a photo lies on top of it.
    const photos = sheet.items.filter((item): item is PhotoItem => item.kind === 'photo');
    const texts = sheet.items.filter((item: Item): item is TextItem => item.kind === 'text');
    for (const photo of photos) await this.photo(page, photo, at);
    for (const text of texts) await this.text(page, text, at);
    if ('spine' in sheet && this.shared.options.foldMarks) this.foldMarks(page, sheet, at);
  }

  private async photo(page: PDFPage, item: PhotoItem, at: Place) {
    const image = await this.image(item.asset);
    if (!image) return;
    const clipAt = at(item.clip.x, item.clip.y + item.clip.height);
    const imageAt = at(item.image.x, item.image.y + item.image.height);
    page.pushOperators(
      pushGraphicsState(),
      rectangle(clipAt.x, clipAt.y, item.clip.width * PT, item.clip.height * PT),
      clip(),
      endPath()
    );
    page.drawImage(image, {
      x: imageAt.x,
      y: imageAt.y,
      width: item.image.width * PT,
      height: item.image.height * PT,
    });
    page.pushOperators(popGraphicsState());
  }

  private image(asset: AssetId): Promise<PDFImage | undefined> {
    let image = this.images.get(asset);
    if (!image) {
      image = this.embed(asset);
      this.images.set(asset, image);
    }
    return image;
  }

  private async embed(asset: AssetId): Promise<PDFImage | undefined> {
    const { shared } = this;
    const bytes = await shared.imageBytes(asset);
    if (!bytes) {
      shared.warn({
        code: 'missing-image',
        asset,
        message: `No file was given for the photo ${asset}; its place is left empty.`,
      });
      return undefined;
    }
    const info = imageInfo(bytes);
    if (!info) {
      shared.warn({
        code: 'unsupported-image',
        asset,
        message: `The file of the photo ${asset} is neither a JPEG nor a PNG; its place is left empty.`,
      });
      return undefined;
    }
    const known = shared.book.assets[asset];
    if (known && info.width > 0 && info.height > 0) {
      const stored = info.width / info.height;
      const meant = known.width / known.height;
      if (Math.abs(stored / meant - 1) > 0.02) {
        shared.warn({
          code: 'image-shape',
          asset,
          message: `The file of the photo ${asset} is ${info.width} × ${info.height} pixels, not the shape the book has for it (${known.width} × ${known.height}), and is drawn stretched. A file must be upright: EXIF orientation is not read.`,
        });
      }
    }
    const image =
      info.type === 'png' ? await this.doc.embedPng(bytes) : await this.doc.embedJpg(bytes);
    if (shared.pdfx) await this.tag(image, asset);
    else if (shared.mode === 'cmyk' && (info.type === 'png' || info.channels === 3)) {
      shared.warn({
        code: 'rgb-image',
        asset,
        message: `The photo ${asset} is in RGB in a file whose text is in CMYK; the printer converts it.`,
      });
    }
    return image;
  }

  /**
   * For PDF/X-4: says which colours a photo's numbers mean. An RGB photo
   * gets its profile; a CMYK one is taken to be in the press's own colours,
   * which only a CMYK output intent gives it.
   */
  private async tag(image: PDFImage, asset: AssetId) {
    const { doc, shared } = this;
    await image.embed();
    const stream = doc.context.lookup(image.ref);
    if (!(stream instanceof PDFRawStream)) return;
    const space = stream.dict.get(PDFName.of('ColorSpace'));
    if (space === PDFName.of('DeviceRGB')) {
      if (!this.rgbProfile) {
        const given = shared.options.rgbProfile;
        const profile = given && profileChannels(given) === 3 ? given : srgbProfile();
        this.rgbProfile = doc.context.register(
          doc.context.flateStream(profile, { N: 3, Alternate: 'DeviceRGB' })
        );
      }
      stream.dict.set(PDFName.of('ColorSpace'), doc.context.obj(['ICCBased', this.rgbProfile]));
    } else if (space === PDFName.of('DeviceCMYK') && shared.intent !== 4) {
      this.warn(
        {
          code: 'cmyk-image',
          asset,
          message: `The photo ${asset} is in CMYK, with nothing to say which CMYK: PDF/X-4 takes that only in a file made for a CMYK press.`,
        },
        true
      );
    }
  }

  private async text(page: PDFPage, item: TextItem, at: Place) {
    if (item.lines.length === 0) return;
    const face = await this.face(item.font.family, item.font.generic, item.font.weight);
    const size = item.font.size;
    const color = this.shared.colour(this.shared.book.theme.ink);
    const share = item.font.align === 'center' ? 0.5 : item.font.align === 'end' ? 1 : 0;
    for (const line of item.lines) {
      const text = this.drawable(line.text, face, item.font.family);
      // The line was measured from a table; where the font's own width
      // differs, keep the line's alignment, not its left edge.
      const width = face.font.widthOfTextAtSize(text, size) / PT;
      const x = line.x + (line.width - width) * share;
      const start = upright(item.box, item.turn, x, line.baseline);
      const point = at(start.x, start.y);
      page.drawText(text, {
        x: point.x,
        y: point.y,
        size,
        font: face.font,
        color,
        ...(item.turn ? { rotate: degrees(-item.turn) } : {}),
      });
    }
  }

  /** The text with what the font cannot draw replaced, and a warning for it. */
  private drawable(text: string, face: Face, family: string): string {
    let out = '';
    let missing = '';
    for (const char of text) {
      if (face.has.has(char.codePointAt(0) ?? 0)) out += char;
      else {
        out += face.has.has(0x3f) ? '?' : '';
        missing += char;
      }
    }
    if (missing) {
      this.shared.warn({
        code: 'missing-glyph',
        family,
        message: `The font drawn for ${family} has no glyph for “${[...new Set(missing)].join('')}”; a question mark stands in.`,
      });
    }
    return out;
  }

  private face(
    family: string,
    generic: 'serif' | 'sans-serif',
    weight: 'regular' | 'bold'
  ): Promise<Face> {
    const key = `${family}:${weight}`;
    let face = this.faces.get(key);
    if (!face) {
      face = this.embedFace(family, generic, weight);
      this.faces.set(key, face);
    }
    return face;
  }

  private async embedFace(
    family: string,
    generic: 'serif' | 'sans-serif',
    weight: 'regular' | 'bold'
  ): Promise<Face> {
    const { shared, doc } = this;
    const files = shared.options.fonts?.[family];
    if (files) {
      if (weight === 'bold' && !files.bold) {
        shared.warn({
          code: 'missing-bold',
          family,
          message: `No bold file was given for ${family}; its bold text is drawn in the regular face.`,
        });
      }
      const bytes = weight === 'bold' ? (files.bold ?? files.regular) : files.regular;
      const font = await this.embedFile(bytes);
      if (font) return { font, has: new Set(font.getCharacterSet()) };
    }
    const stands = generic === 'serif' ? 'Times' : 'Helvetica';
    this.warn(
      {
        code: files ? 'unsupported-font' : 'missing-font',
        family,
        message: files
          ? `The font file given for ${family} could not be read (a WOFF2 file is not taken: give TrueType, OpenType or WOFF); its text is drawn in ${stands}, which is not embedded, and its lines may run short or long.`
          : `No font file was given for ${family}; its text is drawn in ${stands}, which is not embedded, and its lines may run short or long.`,
      },
      true
    );
    const bold = weight === 'bold';
    const standard =
      generic === 'serif'
        ? bold
          ? StandardFonts.TimesRomanBold
          : StandardFonts.TimesRoman
        : bold
          ? StandardFonts.HelveticaBold
          : StandardFonts.Helvetica;
    const font = await doc.embedFont(standard);
    return { font, has: new Set(font.getCharacterSet()) };
  }

  /**
   * A font file, embedded as a subset; undefined for one that cannot be. A
   * WOFF2 file is turned away: its glyphs with accents fail in the subsetter,
   * after the fact, where nothing can catch it.
   */
  private async embedFile(bytes: Uint8Array): Promise<PDFFont | undefined> {
    const woff2 = [0x77, 0x4f, 0x46, 0x32].every((byte, index) => bytes[index] === byte);
    if (woff2) return undefined;
    try {
      return await this.doc.embedFont(bytes, { subset: true });
    } catch {
      return undefined;
    }
  }

  /** A short line in the bleed at each fold, above and below the cover. */
  private foldMarks(page: PDFPage, cover: CoverLayout, at: Place) {
    const GAP = 1;
    const color = this.shared.colour('#000000');
    const top = cover.trim.y - cover.bleed.y;
    const bottom = cover.bleed.y + cover.bleed.height - (cover.trim.y + cover.trim.height);
    for (const x of [cover.spine.x, cover.spine.x + cover.spine.width]) {
      if (top > GAP) {
        page.drawLine({
          start: at(x, cover.bleed.y),
          end: at(x, cover.trim.y - GAP),
          thickness: 0.25,
          color,
        });
      }
      if (bottom > GAP) {
        page.drawLine({
          start: at(x, cover.trim.y + cover.trim.height + GAP),
          end: at(x, cover.bleed.y + cover.bleed.height),
          thickness: 0.25,
          color,
        });
      }
    }
  }
}

type Place = (x: number, y: number) => { x: number; y: number };

/**
 * A point of a text's lines on its page. A turned text's lines are placed in
 * its box turned back upright: along the text is down the page for a turn of
 * 90, up the page for -90.
 */
function upright(box: Box, turn: 90 | -90 | undefined, along: number, down: number) {
  if (turn === 90) return { x: box.x + box.width - down, y: box.y + along };
  if (turn === -90) return { x: box.x + down, y: box.y + box.height - along };
  return { x: box.x + along, y: box.y + down };
}
