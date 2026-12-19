// Layout: a book in, every photo and text placed in millimetres out. Pure,
// with no drawing in it: a renderer (HTML, a PDF) draws each item at the place
// given. Where a thing goes is decided here, so the web and the print agree.
//
// A page's coordinates start at the top left of the page as cut (its trim).
// The cover is one sheet, back, spine and front, with its own coordinates
// from the sheet's top left.
//
// Text is set here too: an item has its box and its lines, broken once, so
// every renderer draws the same lines.

import { coverPlaces, type FilledPlace, insidePlaces } from '../book/places.js';
import {
  type AssetId,
  type Book,
  type BookFormat,
  type Box,
  type PhotoContent,
  type Point,
  pageCount,
  pageOf,
  placeKey,
  type SlotRef,
  type SpreadId,
  type TextRole,
  type TextStyle,
} from '../book/types.js';
import { templateIndex } from '../templates/builtin.js';
import type { CoverPanel, Edge, SlotSpec, Template } from '../templates/types.js';
import { type SetFont, setText, type TextLine, type Typefaces } from './set-text.js';

/** What a printer asks of a book. Data the host supplies. */
export interface PrinterProfile {
  bleed: number;
  safe: number;
  /** The fewest pixels per inch a photo should have as printed. */
  minPpi: number;
  pages: { min: number; max: number; multipleOf: number };
  /** Millimetres of spine for a page count. */
  spineWidth(pages: number): number;
  /** The thinnest spine that takes text. */
  minSpineForText: number;
  /** Extra round the cover for a hardcover's wrap. */
  coverWrap?: number;
}

export interface LayoutOptions {
  /** Screen: clipped at the trim. Print: with bleed. */
  target: 'screen' | 'print';
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** Gives the spine its width, and the cover its wrap. */
  printer?: PrinterProfile;
  /**
   * Faces of the host's own, by family name, for a theme that names a family
   * the core has no widths for. Without one, such a family is measured as
   * Source Sans 3 and its lines may run short or long.
   */
  typefaces?: Typefaces;
}

export interface PhotoItem {
  kind: 'photo';
  at: SlotRef;
  asset: AssetId;
  /** What is seen. */
  clip: Box;
  /** Where the whole photo lies; larger than the clip where it is cropped. */
  image: Box;
  /** Where the photo's focus point lies. */
  focus: Point;
  /** Pixels per inch as printed. */
  ppi: number;
  alt?: string;
  /** Items with the same figure are one figure: photos and their caption. */
  figure?: string;
  /** The photo goes on across the fold, onto the facing page. */
  across?: true;
}

export interface TextItem {
  kind: 'text';
  at: SlotRef;
  box: Box;
  /** The text as stored, marks and all. The lines hold its words alone. */
  markdown: string;
  role: TextRole;
  /** The name of the theme's text style it is set in. */
  style: string;
  /** The font it was set in: for a text that shrinks to fit, at the size that fitted. */
  font: SetFont;
  /**
   * The lines, placed from the top left of `box`. For a turned text they are
   * placed in the box turned back upright: as wide as the box is tall.
   */
  lines: TextLine[];
  /** The text did not fit at its smallest size, and was cut with an ellipsis. */
  overflow?: true;
  figure?: string;
  /** On a spine: a quarter turn, clockwise (text running down) or the other way. */
  turn?: 90 | -90;
}

export type Item = PhotoItem | TextItem;

/** A slot's place on a page, filled or not: what an editor draws to drop into. */
export interface SlotBox {
  at: SlotRef;
  kind: 'photo' | 'text';
  box: Box;
  role?: TextRole;
  empty: boolean;
}

export interface PageLayout {
  number: number;
  side: 'left' | 'right';
  /** The spread the page is in; left out for the opening and the closing page. */
  spread?: SpreadId;
  /** The page as cut. */
  trim: Box;
  /** The page with bleed, on the edges that have it: the fold has none. */
  bleed: Box;
  /** In reading order. */
  items: Item[];
  slots: SlotBox[];
}

export interface CoverLayout {
  /** The whole sheet as cut, and with bleed (and the wrap, for a hardcover). */
  trim: Box;
  bleed: Box;
  /** The three panels on the sheet; the folds are where they meet. */
  back: Box;
  spine: Box;
  front: Box;
  /** False where no printer gave the spine's width, and it is a guess. */
  spineKnown: boolean;
  /** In reading order: the front, then the spine, then the back. */
  items: Item[];
  slots: SlotBox[];
}

export interface BookLayout {
  cover: CoverLayout;
  /** Every page of the inside, from page 1, blank ones too. */
  pages: PageLayout[];
}

const EDGE_EPSILON = 1e-6;

export function layoutBook(book: Book, options: LayoutOptions): BookLayout {
  const templates = templateIndex(options.templates, book.templates);
  const { format } = book;
  const print = options.target === 'print';
  const W = format.width;
  const H = format.height;

  const text: TextSetting = options.typefaces ? { typefaces: options.typefaces } : {};
  const pages: PageLayout[] = [];
  const total = pageCount(book);
  for (let number = 1; number <= total; number++) {
    const side = number % 2 === 0 ? 'left' : 'right';
    const spread =
      number > 1 && number < total ? book.spreads[Math.floor(number / 2) - 1] : undefined;
    pages.push({
      number,
      side,
      ...(spread ? { spread: spread.id } : {}),
      trim: { x: 0, y: 0, width: W, height: H },
      bleed: pagePaper(format, side),
      items: [],
      slots: [],
    });
  }
  const pageAt = (number: number) => pages[number - 1]!;

  for (const filled of insidePlaces(book)) {
    const template = templates.get(filled.template);
    if (!template) continue;
    const place = filled.place;
    const whole = 'spread' in place && place.side === undefined;
    const firstPage = pageOf(book, place);
    if (firstPage === undefined) continue;

    if (!whole) {
      const page = pageAt(firstPage);
      const area = pageArea(format, page.side);
      const paper = page.bleed;
      const visible = print ? paper : page.trim;
      for (const spec of template.slots) {
        const full = resolveBox(spec, area, paper, book.theme.gap);
        place_(book, filled, template, spec, full, [{ page, visible, dx: 0 }], text);
      }
      continue;
    }

    // One template across both pages, in the left page's coordinates.
    const left = pageAt(firstPage);
    const right = pageAt(firstPage + 1);
    const { area, paper } = templateArea(format, 'spread');
    const leftVisible = print ? left.bleed : left.trim;
    const rightVisible = print ? right.bleed : right.trim;
    for (const spec of template.slots) {
      const full = resolveBox(spec, area, paper, book.theme.gap);
      place_(
        book,
        filled,
        template,
        spec,
        full,
        [
          { page: left, visible: leftVisible, dx: 0 },
          { page: right, visible: rightVisible, dx: W },
        ],
        text
      );
    }
  }

  return { cover: layoutCover(book, options, templates), pages };
}

/** A page with bleed on its outer edges; the fold has none. */
function pagePaper(format: BookFormat, side: 'left' | 'right'): Box {
  const { width: W, height: H, bleed } = format;
  return { x: side === 'left' ? -bleed : 0, y: -bleed, width: W + bleed, height: H + 2 * bleed };
}

/** The area of a page inside its margins: the safe distance, and the gutter at the fold. */
function pageArea(format: BookFormat, side: 'left' | 'right'): Box {
  const { width: W, height: H, safe, gutter } = format;
  return {
    x: side === 'left' ? safe : safe + gutter,
    y: safe,
    width: W - 2 * safe - gutter,
    height: H - 2 * safe,
  };
}

/**
 * Where a template for a page or a spread lies, in the page's own
 * millimetres (a spread's are its left page's): the area inside the margins
 * that its fractions are of, and the paper a bleeding edge runs to.
 */
export function templateArea(
  format: BookFormat,
  scope: 'page' | 'spread',
  side: 'left' | 'right' = 'right'
): { area: Box; paper: Box } {
  if (scope === 'page') return { area: pageArea(format, side), paper: pagePaper(format, side) };
  const { width: W, height: H, bleed, safe } = format;
  return {
    area: { x: safe, y: safe, width: 2 * W - 2 * safe, height: H - 2 * safe },
    paper: { x: -bleed, y: -bleed, width: 2 * W + 2 * bleed, height: H + 2 * bleed },
  };
}

/**
 * A slot's box in millimetres: its fractions of the area, with half the gap
 * taken off each edge of a photo that meets another slot inside the area,
 * and each edge listed in `bleeds` run out to the paper's.
 */
export function slotBox(spec: SlotSpec, area: Box, paper: Box, gap: number): Box {
  return resolveBox(spec, area, paper, gap);
}

function resolveBox(spec: SlotSpec, area: Box, paper: Box, gap: number): Box {
  const inside = (fraction: number) => fraction > EDGE_EPSILON && fraction < 1 - EDGE_EPSILON;
  const half = spec.kind === 'photo' ? gap / 2 : 0;
  const { x, y, width, height } = spec.box;
  let x1 = area.x + x * area.width + (inside(x) ? half : 0);
  let x2 = area.x + (x + width) * area.width - (inside(x + width) ? half : 0);
  let y1 = area.y + y * area.height + (inside(y) ? half : 0);
  let y2 = area.y + (y + height) * area.height - (inside(y + height) ? half : 0);
  const bleeds = (edge: Edge) => spec.bleeds?.includes(edge);
  if (bleeds('left')) x1 = paper.x;
  if (bleeds('right')) x2 = paper.x + paper.width;
  if (bleeds('top')) y1 = paper.y;
  if (bleeds('bottom')) y2 = paper.y + paper.height;
  return { x: x1, y: y1, width: Math.max(0, x2 - x1), height: Math.max(0, y2 - y1) };
}

function intersect(a: Box, b: Box): Box | undefined {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 - x1 <= EDGE_EPSILON || y2 - y1 <= EDGE_EPSILON) return undefined;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

const shift = (box: Box, dx: number): Box => ({ ...box, x: box.x - dx });

/**
 * Where the whole photo lies so that it fills a box: scaled to cover it,
 * times the zoom, with the focus point as near the box's middle as it can be
 * while the photo still covers the box.
 */
export function coverImage(
  box: Box,
  pixels: { width: number; height: number },
  content: Pick<PhotoContent, 'focus' | 'zoom'> = {}
): { image: Box; focus: Point; ppi: number } {
  const zoom = Math.max(1, content.zoom ?? 1);
  const focus = content.focus ?? { x: 0.5, y: 0.5 };
  const scale = Math.max(box.width / pixels.width, box.height / pixels.height) * zoom;
  const width = pixels.width * scale;
  const height = pixels.height * scale;
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const x = clamp(box.x + box.width / 2 - focus.x * width, box.x + box.width - width, box.x);
  const y = clamp(box.y + box.height / 2 - focus.y * height, box.y + box.height - height, box.y);
  return {
    image: { x, y, width, height },
    focus: { x: x + focus.x * width, y: y + focus.y * height },
    ppi: scale > 0 ? 25.4 / scale : 0,
  };
}

/** What setting a text needs beside the book. */
interface TextSetting {
  typefaces?: Typefaces;
  /** No printer gave the spine's width. */
  guessedSpine?: boolean;
}

/** For a theme with no `body` style: the default theme's. */
const FALLBACK_STYLE: TextStyle = {
  font: 'body',
  size: 11,
  weight: 'regular',
  lineHeight: 1.45,
  align: 'start',
};

interface Target {
  page: { items: Item[]; slots: SlotBox[] };
  /** What of the page shows: its trim on screen, with bleed in print. */
  visible: Box;
  /** The page's offset in the coordinates the box is in. */
  dx: number;
}

/** The id of the figure a slot belongs to, where a caption ties it to others. */
function figureOf(filled: FilledPlace, template: Template, spec: SlotSpec): string | undefined {
  const caption = spec.captionOf
    ? spec
    : template.slots.find((other) => other.kind === 'text' && other.captionOf?.includes(spec.name));
  if (!caption) return undefined;
  return `${placeKey(filled.place)}#${caption.name}`;
}

/** Puts one slot on the page or pages it reaches. */
function place_(
  book: Book,
  filled: FilledPlace,
  template: Template,
  spec: SlotSpec,
  full: Box,
  targets: Target[],
  text: TextSetting,
  turn?: 90 | -90
) {
  const at = { ...filled.place, slot: spec.name } as SlotRef;
  const content = filled.slots[spec.name];
  const role = spec.kind === 'text' ? (spec.role ?? 'body') : undefined;
  const figure = figureOf(filled, template, spec);

  if (spec.kind === 'text') {
    // A text is not cut in two: it goes on the page its middle is on.
    const middle = full.x + full.width / 2;
    const target =
      targets.find(
        ({ visible, dx }) => middle >= visible.x + dx && middle <= visible.x + dx + visible.width
      ) ?? targets[0]!;
    const box = shift(full, target.dx);
    const filledText = content?.kind === 'text' && content.markdown.trim() !== '';
    target.page.slots.push({ at, kind: 'text', box, role: role!, empty: !filledText });
    if (content?.kind === 'text' && filledText) {
      const styleName =
        content.style && book.theme.text[content.style] ? content.style : (role ?? 'body');
      const style = book.theme.text[styleName] ?? book.theme.text.body ?? FALLBACK_STYLE;
      // A turned text runs along the box's height, and stands in the middle of its width.
      const set = setText(
        content.markdown,
        turn ? { width: box.height, height: box.width } : box,
        style,
        book.theme,
        { ...(text.typefaces ? { typefaces: text.typefaces } : {}), middle: turn !== undefined }
      );
      // A spine of a guessed width that is too thin for its text shows none.
      if (turn && set.overflow && text.guessedSpine) return;
      target.page.items.push({
        kind: 'text',
        at,
        box,
        markdown: content.markdown,
        role: role!,
        style: styleName,
        font: set.font,
        lines: set.lines,
        ...(set.overflow ? { overflow: true as const } : {}),
        ...(figure ? { figure } : {}),
        ...(turn ? { turn } : {}),
      });
    }
    return;
  }

  const asset = content?.kind === 'photo' ? book.assets[content.asset] : undefined;
  const placed = asset && content?.kind === 'photo' ? coverImage(full, asset, content) : undefined;
  const parts = targets.flatMap((target) => {
    const clip = intersect(full, shift(target.visible, -target.dx));
    return clip ? [{ target, clip }] : [];
  });
  for (const { target, clip } of parts) {
    target.page.slots.push({ at, kind: 'photo', box: shift(clip, target.dx), empty: !placed });
    if (!placed || !asset || content?.kind !== 'photo') continue;
    target.page.items.push({
      kind: 'photo',
      at,
      asset: asset.id,
      clip: shift(clip, target.dx),
      image: shift(placed.image, target.dx),
      focus: { x: placed.focus.x - target.dx, y: placed.focus.y },
      ppi: placed.ppi,
      ...(asset.alt !== undefined ? { alt: asset.alt } : {}),
      ...(figure ? { figure } : {}),
      ...(parts.length > 1 ? { across: true as const } : {}),
    });
  }
}

/** A spine's width where no printer says: a guess from the page count, for the screen. */
export function nominalSpine(pages: number): number {
  return Math.max(4, Math.round(pages * 0.12 * 10) / 10);
}

function layoutCover(
  book: Book,
  options: LayoutOptions,
  templates: Map<string, Template>
): CoverLayout {
  const { format } = book;
  const { width: W, height: H, safe } = format;
  const print = options.target === 'print';
  const printer = options.printer;
  const pages = pageCount(book);
  const S = printer ? printer.spineWidth(pages) : nominalSpine(pages);
  const outer = format.bleed + (printer?.coverWrap ?? 0);

  const trim: Box = { x: 0, y: 0, width: 2 * W + S, height: H };
  const paper: Box = { x: -outer, y: -outer, width: trim.width + 2 * outer, height: H + 2 * outer };
  const back: Box = { x: 0, y: 0, width: W, height: H };
  const spine: Box = { x: W, y: 0, width: S, height: H };
  const front: Box = { x: W + S, y: 0, width: W, height: H };
  const layout: CoverLayout = {
    trim,
    bleed: paper,
    back,
    spine,
    front,
    spineKnown: printer !== undefined,
    items: [],
    slots: [],
  };
  const target: Target = { page: layout, visible: print ? paper : trim, dx: 0 };
  const inset = (panel: Box): Box => ({
    x: panel.x + safe,
    y: panel.y + safe,
    width: panel.width - 2 * safe,
    height: panel.height - 2 * safe,
  });
  /** A panel's area, and how far a bleeding edge runs: to the paper's edge, or to the fold. */
  const panels: Record<CoverPanel, { area: Box; paper: Box }> = {
    sheet: { area: trim, paper },
    back: { area: inset(back), paper: { ...paper, width: W + outer } },
    front: { area: inset(front), paper: { ...paper, x: front.x, width: W + outer } },
    spine: { area: spine, paper: { ...paper, x: spine.x, width: S } },
  };
  const spineTooThin = printer !== undefined && S < printer.minSpineForText;
  const text: TextSetting = {
    ...(options.typefaces ? { typefaces: options.typefaces } : {}),
    guessedSpine: printer === undefined,
  };

  for (const filled of coverPlaces(book)) {
    const template = templates.get(filled.template);
    if (!template || !('cover' in filled.place)) continue;
    const where = filled.place.cover;
    for (const spec of template.slots) {
      const panel: CoverPanel = where === 'sheet' ? (spec.panel ?? 'sheet') : where;
      const { area, paper: reach } = panels[panel];
      const onSpine = panel === 'spine' && spec.kind === 'text';
      if (onSpine && spineTooThin) continue;
      // A spine's text keeps the safe distance from the head and the foot.
      const within = onSpine ? { ...area, y: area.y + safe, height: area.height - 2 * safe } : area;
      const full = resolveBox(spec, within, reach, book.theme.gap);
      const turn = onSpine ? (spec.direction === 'up' ? -90 : 90) : undefined;
      place_(book, filled, template, spec, full, [target], text, turn);
    }
  }
  return layout;
}
