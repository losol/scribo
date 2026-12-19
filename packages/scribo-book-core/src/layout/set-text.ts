// Text set in lines, with the code that sets Ratio UI's posters: measured
// from tables of advance widths read from the font files, not in a browser,
// so a server, a browser and a PDF break the same lines.
//
// The measuring is in points, the unit a theme's sizes are in; what comes
// out is millimetres, the layout's unit.

import { fitText, POSTER_FACES, posterTypeface } from '@eventuras/ratio-ui-core/posters';
import { plainText } from '../book/text.js';
import type { Box, TextStyle, Theme } from '../book/types.js';

export const MM_PER_POINT = 25.4 / 72;

/** An empty line between two paragraphs, as a share of a line. */
export const PARAGRAPH_GAP = 0.5;

/** How wide a run of text is, in the unit its size is in. */
export type MeasureText = (
  text: string,
  font: { size: number; weight: 'regular' | 'bold'; letterSpacing: number }
) => number;

/**
 * A face to set text in, where the host has one of its own: how to measure
 * it, and its ascent and descent in em. `tableMeasure` of
 * `@eventuras/ratio-ui-core/posters` makes a measure from a font's widths.
 */
export interface Typeface {
  ascent: number;
  descent: number;
  measure: MeasureText;
  /** The CSS generic family to fall back on. `sans-serif` when not said. */
  generic?: 'serif' | 'sans-serif';
}

/** The host's faces, by family name. They win over the built-in tables. */
export type Typefaces = Readonly<Record<string, Typeface>>;

/** The families the core can measure with no help: the faces Ratio UI's themes ship. */
export const MEASURED_FAMILIES: readonly string[] = Object.keys(POSTER_FACES);

/** True when a family's lines are measured from its own widths, not as another face's. */
export function isMeasured(family: string, typefaces?: Typefaces): boolean {
  return typefaces?.[family] !== undefined || POSTER_FACES[family] !== undefined;
}

function faceOf(family: string, typefaces?: Typefaces): Required<Typeface> {
  const own = typefaces?.[family];
  if (own) return { generic: 'sans-serif', ...own };
  const face = posterTypeface(family);
  return {
    ascent: face.ascent,
    descent: face.descent,
    measure: face.measure,
    // A family with no table is measured as Source Sans 3, and falls back as it does.
    generic: POSTER_FACES[family]?.generic ?? 'sans-serif',
  };
}

/** One line as set. Its numbers are millimetres from the top left of the text's box. */
export interface TextLine {
  text: string;
  /** The line's left edge, after alignment. */
  x: number;
  /** The top of the line: its baseline less its share of the line height. */
  y: number;
  /** Where the letters stand. */
  baseline: number;
  width: number;
  /** Which paragraph of the text the line is in, from 0. */
  paragraph: number;
}

/** The font a text was set in. */
export interface SetFont {
  family: string;
  generic: 'serif' | 'sans-serif';
  /** Points: the size the text got, which for a text that shrinks is the size that fitted. */
  size: number;
  weight: 'regular' | 'bold';
  /** A line's height, as a multiple of the size. */
  lineHeight: number;
  align: 'start' | 'center' | 'end';
}

export interface SetText {
  lines: TextLine[];
  font: SetFont;
  /** True when the text did not fit at its smallest size, and was cut. */
  overflow: boolean;
}

/**
 * Sets a text in a box of the given width and height (millimetres), at the
 * largest size of its style that fits. Marks are not set: the text is its
 * words. `middle` puts the lines in the middle of the height, for a spine.
 */
export function setText(
  markdown: string,
  size: Pick<Box, 'width' | 'height'>,
  style: TextStyle,
  theme: Theme,
  options: { typefaces?: Typefaces; middle?: boolean } = {}
): SetText {
  const family = theme.fonts[style.font];
  const face = faceOf(family, options.typefaces);
  const width = size.width / MM_PER_POINT;
  const height = size.height / MM_PER_POINT;
  const fitted = fitText(
    plainText(markdown),
    {
      width,
      height,
      size: style.size,
      weight: style.weight,
      letterSpacing: 0,
      lineHeight: style.lineHeight,
      paragraphGap: PARAGRAPH_GAP,
    },
    face.measure
  );

  const points = fitted.font.size;
  const line = points * style.lineHeight;
  // As CSS places a line: the letters' height in the middle of the line's.
  const rise = (line - (face.ascent + face.descent) * points) / 2 + face.ascent * points;
  const total = fitted.lines.reduce((sum, one) => sum + (one.gap ? line * PARAGRAPH_GAP : line), 0);
  let y = options.middle ? Math.max(0, (height - total) / 2) : 0;
  let paragraph = 0;
  const lines: TextLine[] = [];
  for (const one of fitted.lines) {
    if (one.gap) {
      y += line * PARAGRAPH_GAP;
      paragraph += 1;
      continue;
    }
    const measured = face.measure(one.text, fitted.font);
    const free = Math.max(0, width - measured);
    const x = style.align === 'center' ? free / 2 : style.align === 'end' ? free : 0;
    lines.push({
      text: one.text,
      x: x * MM_PER_POINT,
      y: y * MM_PER_POINT,
      baseline: (y + rise) * MM_PER_POINT,
      width: measured * MM_PER_POINT,
      paragraph,
    });
    y += line;
  }

  return {
    lines,
    font: {
      family,
      generic: face.generic,
      size: points,
      weight: style.weight,
      lineHeight: style.lineHeight,
      align: style.align,
    },
    overflow: fitted.overflow,
  };
}
