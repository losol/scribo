import type { Book, BookFormat, Theme } from './types.js';

/** Formats to start from. Bleed, safe distance and gutter are common values; a printer's own win. */
export const FORMATS = {
  'square-21': { width: 210, height: 210, bleed: 3, safe: 10, gutter: 5 },
  'square-30': { width: 300, height: 300, bleed: 3, safe: 12, gutter: 6 },
  'a4-landscape': { width: 297, height: 210, bleed: 3, safe: 10, gutter: 5 },
  'a4-portrait': { width: 210, height: 297, bleed: 3, safe: 10, gutter: 5 },
} as const satisfies Record<string, BookFormat>;

/**
 * A plain theme: white paper, dark ink, the faces of Ratio UI's standard
 * theme. Every text starts at the left: a title and a quote too.
 */
export const DEFAULT_THEME: Theme = {
  fonts: { display: 'Source Serif 4', body: 'Source Sans 3' },
  text: {
    title: {
      font: 'display',
      size: { max: 44, min: 20 },
      weight: 'bold',
      lineHeight: 1.1,
      align: 'start',
    },
    heading: {
      font: 'display',
      size: { max: 22, min: 12 },
      weight: 'bold',
      lineHeight: 1.2,
      align: 'start',
    },
    body: { font: 'body', size: 11, weight: 'regular', lineHeight: 1.45, align: 'start' },
    caption: { font: 'body', size: 9, weight: 'regular', lineHeight: 1.35, align: 'start' },
    quote: {
      font: 'display',
      size: { max: 20, min: 12 },
      weight: 'regular',
      lineHeight: 1.3,
      align: 'start',
    },
  },
  background: '#ffffff',
  ink: '#1a1a1a',
  gap: 3,
};

/** An empty book: a blank cover, a blank opening and closing page, no spreads. */
export function createBook(options: {
  title: string;
  language?: string;
  format?: BookFormat;
  theme?: Theme;
}): Book {
  return {
    version: 1,
    title: options.title,
    ...(options.language ? { language: options.language } : {}),
    format: options.format ?? FORMATS['square-21'],
    theme: options.theme ?? DEFAULT_THEME,
    cover: { kind: 'panels' },
    spreads: [],
    assets: {},
  };
}
