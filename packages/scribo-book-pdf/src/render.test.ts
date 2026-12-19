// @vitest-environment node
import { applyOps, type Book } from '@eventuras/scribo-book-core/book';
import type { PrinterProfile } from '@eventuras/scribo-book-core/layout';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { type RenderPdfOptions, renderPdf } from './index.js';
import { srgbProfile } from './srgb-profile.js';
import { CMYK_JPEG, PICTURES, PNG, sampleFonts, WIDE_JPEG } from './testing/files.js';
import { sampleBook } from './testing/sample.js';

const MM = 72 / 25.4;

const printer: PrinterProfile = {
  bleed: 3,
  safe: 10,
  minPpi: 300,
  pages: { min: 4, max: 200, multipleOf: 2 },
  spineWidth: () => 14,
  minSpineForText: 6,
};

const base = (): RenderPdfOptions => ({
  printer,
  imageBytes: (asset) => PICTURES[asset],
  fonts: sampleFonts(),
  created: new Date('2026-01-01T00:00:00Z'),
});

/** What a page draws, as the operators of its content. */
function contentOf(doc: PDFDocument, index: number): string {
  const contents = doc.getPage(index).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
  return streams
    .map((one) => doc.context.lookup(one))
    .filter((one): one is PDFRawStream => one instanceof PDFRawStream)
    .map((one) => new TextDecoder('latin1').decode(decodePDFRawStream(one).decode()))
    .join('\n');
}

/** Every object of a file, as PDF writes it: what the bytes hide in compressed streams. */
const objectsOf = (doc: PDFDocument) =>
  doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => (object instanceof PDFRawStream ? object.dict : object).toString())
    .join('\n');

/** How many times one run of bytes is found in another. */
function count(haystack: Uint8Array, needle: Uint8Array): number {
  const hay = Buffer.from(haystack);
  const pin = Buffer.from(needle);
  let found = 0;
  for (let at = hay.indexOf(pin); at >= 0; at = hay.indexOf(pin, at + 1)) found += 1;
  return found;
}

const withSpine = (book: Book) =>
  applyOps(book, [{ op: 'setText', at: { cover: 'sheet', slot: 'spine' }, markdown: 'Summer' }]);

describe('renderPdf', () => {
  it('makes two files: every inside page, and the cover as one page', async () => {
    const out = await renderPdf(sampleBook(), base());
    expect(out.warnings).toEqual([]);
    const inside = await PDFDocument.load(out.inside);
    const cover = await PDFDocument.load(out.cover);
    expect(inside.getPageCount()).toBe(8);
    expect(cover.getPageCount()).toBe(1);
    expect(inside.getTitle()).toBe('Summer');
    expect(cover.getTitle()).toBe('Summer (cover)');
  });

  it('gives a page its trim plus bleed on the outer edges, none at the fold', async () => {
    const out = await renderPdf(sampleBook(), base());
    const inside = await PDFDocument.load(out.inside);
    const right = inside.getPage(0);
    const left = inside.getPage(1);
    for (const page of [right, left]) {
      expect(page.getWidth()).toBeCloseTo(213 * MM, 3);
      expect(page.getHeight()).toBeCloseTo(216 * MM, 3);
      expect(page.getBleedBox()).toEqual(page.getMediaBox());
      expect(page.getTrimBox().width).toBeCloseTo(210 * MM, 3);
      expect(page.getTrimBox().height).toBeCloseTo(210 * MM, 3);
      expect(page.getTrimBox().y).toBeCloseTo(3 * MM, 3);
    }
    // Page 1 is a right-hand page: its fold is on the left.
    expect(right.getTrimBox().x).toBeCloseTo(0, 3);
    expect(left.getTrimBox().x).toBeCloseTo(3 * MM, 3);
  });

  it('makes the cover one sheet of back, spine and front, with bleed all round', async () => {
    const out = await renderPdf(sampleBook(), base());
    const page = (await PDFDocument.load(out.cover)).getPage(0);
    expect(page.getWidth()).toBeCloseTo((210 + 14 + 210 + 6) * MM, 3);
    expect(page.getTrimBox().x).toBeCloseTo(3 * MM, 3);
    expect(page.getTrimBox().width).toBeCloseTo((210 + 14 + 210) * MM, 3);
  });

  it('puts a JPEG in as the file it is, once however often it is used', async () => {
    const book = sampleBook();
    const out = await renderPdf(book, {
      ...base(),
      imageBytes: (asset) => (asset === 'sea' ? CMYK_JPEG : PICTURES[asset]),
    });
    // The sea is on both pages of a spread, and on the cover.
    expect(count(out.inside, CMYK_JPEG)).toBe(1);
    expect(count(out.cover, CMYK_JPEG)).toBe(1);
    const inside = await PDFDocument.load(out.inside);
    expect(contentOf(inside, 3)).toMatch(/ Do\b/);
    expect(contentOf(inside, 4)).toMatch(/ Do\b/);
  });

  it('asks for each photo once', async () => {
    const asked: string[] = [];
    await renderPdf(sampleBook(), {
      ...base(),
      imageBytes: async (asset) => {
        asked.push(asset);
        return PICTURES[asset];
      },
    });
    expect(asked.sort()).toEqual(['boat', 'ida', 'ole', 'sea']);
  });

  it('takes a PNG', async () => {
    const out = await renderPdf(sampleBook(), {
      ...base(),
      imageBytes: (asset) => (asset === 'boat' ? PNG : PICTURES[asset]),
    });
    expect(out.warnings).toEqual([]);
    expect(contentOf(await PDFDocument.load(out.inside), 1)).toMatch(/ Do\b/);
  });

  it('leaves a photo out, with a warning, when it has no file or one it cannot read', async () => {
    const out = await renderPdf(sampleBook(), {
      ...base(),
      imageBytes: (asset) =>
        asset === 'boat'
          ? undefined
          : asset === 'ida'
            ? new TextEncoder().encode('RIFF....WEBPVP8 ')
            : PICTURES[asset],
    });
    expect(out.warnings.map((one) => [one.code, one.asset])).toEqual([
      ['missing-image', 'boat'],
      ['unsupported-image', 'ida'],
    ]);
    const inside = await PDFDocument.load(out.inside);
    expect(contentOf(inside, 1)).not.toMatch(/ Do\b/);
  });

  it('warns of a file in another shape than the book has for the photo', async () => {
    const out = await renderPdf(sampleBook(), {
      ...base(),
      imageBytes: (asset) => (asset === 'ida' ? WIDE_JPEG : PICTURES[asset]),
    });
    expect(out.warnings.map((one) => [one.code, one.asset])).toEqual([['image-shape', 'ida']]);
  });

  it('embeds the fonts it is given, and writes text in the theme’s ink as RGB', async () => {
    const out = await renderPdf(sampleBook(), base());
    const inside = await PDFDocument.load(out.inside);
    const text = contentOf(inside, 0);
    expect(text).toMatch(/ rg\b/);
    expect(text).not.toMatch(/ k\b/);
    expect(text).toMatch(/ Tj\b/);
    expect(objectsOf(inside)).toContain('/FontFile');
    expect(objectsOf(inside)).not.toContain('/Helvetica');
  });

  it('falls back on a standard font, with a warning, for a family with no file', async () => {
    const { fonts: _fonts, ...rest } = base();
    const out = await renderPdf(sampleBook(), rest);
    expect(out.warnings.map((one) => [one.code, one.family])).toEqual([
      ['missing-font', 'Source Serif 4'],
      ['missing-font', 'Source Sans 3'],
    ]);
    expect(objectsOf(await PDFDocument.load(out.inside))).toContain('/Times-Bold');
  });

  it('turns a WOFF2 file away, and one that is no font, with a warning', async () => {
    const fonts = sampleFonts();
    const woff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 1, 0, 0]);
    const out = await renderPdf(sampleBook(), {
      ...base(),
      fonts: {
        'Source Serif 4': { regular: woff2, bold: woff2 },
        'Source Sans 3': { regular: new Uint8Array(40), bold: fonts['Source Sans 3']!.bold! },
      },
    });
    expect(out.warnings.map((one) => [one.code, one.family])).toEqual([
      ['unsupported-font', 'Source Serif 4'],
      ['unsupported-font', 'Source Sans 3'],
    ]);
  });

  it('draws letters with accents from an embedded font', async () => {
    const book = applyOps(sampleBook(), [
      { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'Blåbær på sjøen, été' },
    ]);
    const out = await renderPdf(book, base());
    expect(out.warnings).toEqual([]);
  });

  it('draws bold in the regular face, with a warning, where no bold file is given', async () => {
    const fonts = sampleFonts();
    const out = await renderPdf(sampleBook(), {
      ...base(),
      fonts: { ...fonts, 'Source Serif 4': { regular: fonts['Source Serif 4']!.regular } },
    });
    expect(out.warnings.map((one) => [one.code, one.family])).toEqual([
      ['missing-bold', 'Source Serif 4'],
    ]);
  });

  it('stands a question mark in for a character the font does not have', async () => {
    const book = applyOps(sampleBook(), [
      { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'Sea 海' },
    ]);
    const out = await renderPdf(book, base());
    expect(out.warnings).toHaveLength(1);
    expect(out.warnings[0]).toMatchObject({ code: 'missing-glyph', family: 'Source Serif 4' });
    expect(out.warnings[0]?.message).toContain('海');
  });

  it('writes text and the paper’s colour in CMYK when asked, black as black ink alone', async () => {
    const book = sampleBook();
    book.theme = { ...book.theme, ink: '#000000', background: '#f4efe6' };
    const out = await renderPdf(book, {
      ...base(),
      colour: 'cmyk',
      inks: { '#F4EFE6': [0, 0.02, 0.06, 0.04] },
      imageBytes: () => CMYK_JPEG,
    });
    const text = contentOf(await PDFDocument.load(out.inside), 0);
    expect(text).toMatch(/\b0 0 0 1 k\b/);
    expect(text).toMatch(/\b0 0\.02 0\.06 0\.04 k\b/);
    expect(text).not.toMatch(/ rg\b/);
    // Every photo was handed in as CMYK, in the wide shape.
    expect(out.warnings.map((one) => one.code)).toEqual(['image-shape', 'image-shape']);
  });

  it('says so when a photo is RGB in a CMYK file', async () => {
    const out = await renderPdf(sampleBook(), { ...base(), colour: 'cmyk' });
    expect(out.warnings.map((one) => [one.code, one.asset])).toEqual([
      ['rgb-image', 'boat'],
      ['rgb-image', 'ida'],
      ['rgb-image', 'ole'],
      ['rgb-image', 'sea'],
    ]);
  });

  it('writes the output intent it is given into both files', async () => {
    const profile = new Uint8Array(128);
    profile.set(new TextEncoder().encode('CMYK'), 16);
    const out = await renderPdf(sampleBook(), {
      ...base(),
      outputIntent: { profile, name: 'FOGRA39' },
    });
    expect(out.warnings).toEqual([]);
    for (const file of [out.inside, out.cover]) {
      const doc = await PDFDocument.load(file);
      const intents = doc.catalog.lookup(PDFName.of('OutputIntents'), PDFArray);
      expect(intents.size()).toBe(1);
      expect(objectsOf(doc)).toContain('FOGRA39');
    }
  });

  it('leaves out an output intent that is no profile, with a warning', async () => {
    const out = await renderPdf(sampleBook(), {
      ...base(),
      outputIntent: { profile: new Uint8Array(128), name: 'Nothing' },
    });
    expect(out.warnings.map((one) => one.code)).toEqual(['bad-profile']);
    const doc = await PDFDocument.load(out.inside);
    expect(doc.catalog.get(PDFName.of('OutputIntents'))).toBeUndefined();
  });

  it('turns the spine’s text a quarter, and marks the folds when asked', async () => {
    const book = withSpine(sampleBook());
    const plain = contentOf(await PDFDocument.load((await renderPdf(book, base())).cover), 0);
    const marked = contentOf(
      await PDFDocument.load((await renderPdf(book, { ...base(), foldMarks: true })).cover),
      0
    );
    // A text matrix turned clockwise: the text runs down the spine.
    expect(plain).toMatch(/^[\d.e-]+ -1 1 [\d.e-]+ [\d.]+ [\d.]+ Tm$/m);
    const lines = (content: string) => content.match(/ l\b/g)?.length ?? 0;
    expect(lines(marked) - lines(plain)).toBe(4);
  });

  it('gives the same bytes for the same book and date', async () => {
    const a = await renderPdf(sampleBook(), base());
    const b = await renderPdf(sampleBook(), base());
    expect(Buffer.from(a.inside).equals(Buffer.from(b.inside))).toBe(true);
    expect(Buffer.from(a.cover).equals(Buffer.from(b.cover))).toBe(true);
  });
});

describe('renderPdf as PDF/X-4', () => {
  /** A stand-in for a press's profile: its header says CMYK, and no more is read here. */
  const press = () => {
    const profile = new Uint8Array(128);
    profile.set(new TextEncoder().encode('CMYK'), 16);
    return profile;
  };
  const x4 = (): RenderPdfOptions => ({
    ...base(),
    standard: 'pdfx4',
    outputIntent: { profile: press(), name: 'FOGRA39' },
  });
  const metadataOf = (doc: PDFDocument) => {
    const stream = doc.catalog.lookup(PDFName.of('Metadata'));
    if (!(stream instanceof PDFRawStream)) throw new Error('No metadata');
    // Not compressed: a tool reads it without opening the file.
    expect(stream.dict.get(PDFName.of('Filter'))).toBeUndefined();
    return new TextDecoder().decode(stream.contents);
  };

  it('says it conforms, in both files, when it has what the standard asks', async () => {
    const out = await renderPdf(sampleBook(), x4());
    expect(out.warnings).toEqual([]);
    expect(out.conforms).toBe(true);
    for (const file of [out.inside, out.cover]) {
      expect(new TextDecoder('latin1').decode(file.subarray(0, 8))).toBe('%PDF-1.6');
      const doc = await PDFDocument.load(file);
      const metadata = metadataOf(doc);
      expect(metadata).toContain('<pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>');
      expect(metadata).toContain('<xmp:CreateDate>2026-01-01T00:00:00Z</xmp:CreateDate>');
      expect(doc.context.trailerInfo.ID).toBeDefined();
      expect(objectsOf(doc)).toContain('/Trapped /False');
      expect(doc.catalog.lookup(PDFName.of('OutputIntents'), PDFArray).size()).toBe(1);
    }
    expect(metadataOf(await PDFDocument.load(out.inside))).toContain('>Summer</rdf:li>');
  });

  it('says nothing of a standard when none is asked for', async () => {
    const out = await renderPdf(sampleBook(), base());
    expect(out.conforms).toBeUndefined();
    const doc = await PDFDocument.load(out.inside);
    expect(doc.catalog.get(PDFName.of('Metadata'))).toBeUndefined();
  });

  it('writes text in the profile’s colours, whatever `colour` says', async () => {
    const cmyk = await renderPdf(sampleBook(), { ...x4(), colour: 'srgb' });
    expect(cmyk.warnings.map((one) => one.code)).toEqual(['colour-mismatch']);
    expect(cmyk.conforms).toBe(true);
    const text = contentOf(await PDFDocument.load(cmyk.inside), 0);
    expect(text).toMatch(/ k\b/);
    expect(text).not.toMatch(/ rg\b/);

    const rgb = await renderPdf(sampleBook(), {
      ...x4(),
      outputIntent: { profile: srgbProfile(), name: 'sRGB IEC61966-2.1' },
    });
    expect(rgb.conforms).toBe(true);
    expect(contentOf(await PDFDocument.load(rgb.inside), 0)).toMatch(/ rg\b/);
  });

  it('tags an RGB photo with its profile, and leaves a CMYK one as the press’s own', async () => {
    const out = await renderPdf(sampleBook(), {
      ...x4(),
      imageBytes: (asset) => (asset === 'boat' ? CMYK_JPEG : PICTURES[asset]),
    });
    expect(out.warnings).toEqual([]);
    const objects = objectsOf(await PDFDocument.load(out.inside));
    expect(objects).toMatch(/\/ColorSpace \[ \/ICCBased \d+ 0 R \]/);
    expect(objects).toContain('/ColorSpace /DeviceCMYK');
    expect(objects).not.toContain('/ColorSpace /DeviceRGB');
    // One profile, shared by the three RGB photos.
    expect(objects.match(/\/Alternate \/DeviceRGB/g)).toHaveLength(1);
  });

  it('does not conform with a CMYK photo in a file made for RGB', async () => {
    const out = await renderPdf(sampleBook(), {
      ...x4(),
      outputIntent: { profile: srgbProfile(), name: 'sRGB IEC61966-2.1' },
      imageBytes: (asset) => (asset === 'boat' ? CMYK_JPEG : PICTURES[asset]),
    });
    expect(out.conforms).toBe(false);
    expect(out.warnings).toEqual([
      expect.objectContaining({ code: 'cmyk-image', asset: 'boat', breaksStandard: true }),
    ]);
  });

  it('does not conform, and does not say it does, without an output intent or a font', async () => {
    const { outputIntent: _intent, ...bare } = x4();
    const noIntent = await renderPdf(sampleBook(), bare);
    expect(noIntent.conforms).toBe(false);
    expect(noIntent.warnings).toEqual([
      expect.objectContaining({ code: 'no-output-intent', breaksStandard: true }),
    ]);
    expect(metadataOf(await PDFDocument.load(noIntent.inside))).not.toContain('GTS_PDFXVersion');

    const { fonts: _fonts, ...fontless } = x4();
    const noFont = await renderPdf(sampleBook(), fontless);
    expect(noFont.conforms).toBe(false);
    expect(noFont.warnings.map((one) => [one.code, one.breaksStandard])).toEqual([
      ['missing-font', true],
      ['missing-font', true],
    ]);
    expect(metadataOf(await PDFDocument.load(noFont.cover))).not.toContain('GTS_PDFXVersion');
  });

  it('lets one file conform where only the other falls short', async () => {
    // The boat is on an inside page alone.
    const out = await renderPdf(sampleBook(), {
      ...x4(),
      outputIntent: { profile: srgbProfile(), name: 'sRGB IEC61966-2.1' },
      imageBytes: (asset) => (asset === 'boat' ? CMYK_JPEG : PICTURES[asset]),
    });
    expect(out.conforms).toBe(false);
    expect(metadataOf(await PDFDocument.load(out.inside))).not.toContain('GTS_PDFXVersion');
    expect(metadataOf(await PDFDocument.load(out.cover))).toContain('GTS_PDFXVersion');
  });

  it('does not mark a missing font as breaking where no standard is asked for', async () => {
    const { fonts: _fonts, ...rest } = base();
    const out = await renderPdf(sampleBook(), rest);
    expect(out.warnings.every((one) => one.breaksStandard === undefined)).toBe(true);
  });
});
