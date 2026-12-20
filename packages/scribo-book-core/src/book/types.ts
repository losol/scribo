// The book model: plain data, stored as JSON. Lengths are millimetres, a
// photo's own size is pixels, and a place inside a photo or a template is a
// fraction from 0 to 1.
//
// A book is its cover, an opening page, spreads, and a closing page. The
// opening page is page 1, a right-hand page, alone; the closing page is the
// last, a left-hand page, alone. Every spread between them is whole, so a
// spread can be moved anywhere without losing a side.

import type { Template } from '../templates/types.js';

export type AssetId = string;
export type SpreadId = string;
export type TemplateId = string;
export type SlotName = string;

/** A point inside a photo or a box, as fractions from its top left. */
export interface Point {
  x: number;
  y: number;
}

/** A rectangle. In a template its numbers are fractions; in a layout, millimetres. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BookFormat {
  /** One page, trimmed. */
  width: number;
  height: number;
  /** Cut off at the printer; a photo that reaches an edge reaches this far past it. */
  bleed: number;
  /** Text and the edges of framed photos stay this far inside the trim. */
  safe: number;
  /** Extra kept clear at the fold, each side. 0 for a lay-flat book. */
  gutter: number;
}

export type TextRole = 'title' | 'heading' | 'body' | 'caption' | 'quote';

export interface TextStyle {
  /** Which of the theme's two faces. */
  font: 'display' | 'body';
  /** Points. A range lets the text shrink until it fits its slot. */
  size: number | { max: number; min: number };
  weight: 'regular' | 'bold';
  /** A line's height, as a multiple of the size. */
  lineHeight: number;
  align: 'start' | 'center' | 'end';
}

export interface Theme {
  /** Font family names, as a Ratio UI theme's `font` has them. */
  fonts: { display: string; body: string };
  /** Text styles by name. A text slot uses the style named as its role unless it names another. */
  text: Record<string, TextStyle>;
  /** The paper's colour, sRGB hex. */
  background: string;
  /** The text's colour, sRGB hex. */
  ink: string;
  /** The space between two photos in a template with several. */
  gap: number;
}

export interface PhotoContent {
  kind: 'photo';
  asset: AssetId;
  /** The point of the photo that must stay in view; the middle when not said. */
  focus?: Point;
  /** 1 fills the slot; more crops closer round the focus. */
  zoom?: number;
}

export interface TextContent {
  kind: 'text';
  /** Markdown: paragraphs and line breaks, and the marks an editor may add later. */
  markdown: string;
  /** A text style of the theme, where the slot's own is not wanted. */
  style?: string;
}

export type SlotContent = PhotoContent | TextContent;
export type Slots = Record<SlotName, SlotContent>;

/** A template and what fills its slots. */
export interface PageFill {
  template: TemplateId;
  slots: Slots;
}

export type Spread =
  /** One template across both pages. */
  | { id: SpreadId; kind: 'spread'; template: TemplateId; slots: Slots }
  /** Each page its own template. A side left out is a blank page. */
  | { id: SpreadId; kind: 'pages'; left?: PageFill; right?: PageFill };

/** The cover: one sheet of back, spine and front. */
export type Cover =
  /** One template across the whole sheet. */
  | { kind: 'sheet'; template: TemplateId; slots: Slots }
  /** Each panel its own template. A panel left out is blank. */
  | { kind: 'panels'; front?: PageFill; back?: PageFill; spine?: PageFill };

export interface Asset {
  id: AssetId;
  /** Pixels of the original, upright (after EXIF orientation). */
  width: number;
  height: number;
  /**
   * What the picture shows, for a reader who cannot see it and for an agent.
   * An empty string says the picture is decoration; left out, nobody has said.
   */
  alt?: string;
  /** ISO 8601. */
  takenAt?: string;
  /** The host's own: a file name, a place, people. Passed on untouched. */
  meta?: Record<string, unknown>;
}

export interface Book {
  version: 1;
  title: string;
  /** BCP 47. */
  language?: string;
  format: BookFormat;
  theme: Theme;
  cover: Cover;
  /** Page 1: a right-hand page, alone. Blank when left out. */
  opening?: PageFill;
  /** In reading order. */
  spreads: Spread[];
  /** The last page: a left-hand page, alone. Blank when left out. */
  closing?: PageFill;
  assets: Record<AssetId, Asset>;
  /**
   * Templates of the book's own, beside the built-in ones and the app's: a
   * layout made for one page of this book, by a person or by `suggestLayouts`.
   * They travel with the book, so it is drawn the same wherever it is opened.
   */
  templates?: Template[];
}

/** Somewhere a template can be set. */
export type Place =
  /** A spread: one side of it, or with no side the whole of it. */
  | { spread: SpreadId; side?: 'left' | 'right' }
  | { page: 'opening' | 'closing' }
  /** The cover: the whole sheet, or one panel. */
  | { cover: 'sheet' | 'front' | 'back' | 'spine' };

/** A slot of the template at a place. */
export type SlotRef = Place & { slot: SlotName };

/** A place as one string, for a key or an id. */
export function placeKey(place: Place): string {
  if ('spread' in place) return place.side ? `${place.spread}/${place.side}` : place.spread;
  if ('page' in place) return `@${place.page}`;
  return `@cover/${place.cover}`;
}

/** How many pages the inside of the book has: the opening and closing pages and two per spread. */
export function pageCount(book: Book): number {
  return 2 * book.spreads.length + 2;
}

/** The page number of a place inside the book. A whole spread answers with its left page. */
export function pageOf(book: Book, place: Place): number | undefined {
  if ('page' in place) return place.page === 'opening' ? 1 : pageCount(book);
  if ('cover' in place) return undefined;
  const index = book.spreads.findIndex((spread) => spread.id === place.spread);
  if (index < 0) return undefined;
  return 2 * index + (place.side === 'right' ? 3 : 2);
}
