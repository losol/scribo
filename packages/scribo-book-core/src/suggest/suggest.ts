// Layouts suggested for the photos and texts of one page or one spread:
// several, ranked, each an ordinary template with its slots filled. The same
// content gives the same suggestions, in the same order, every time: nothing
// here is random, so an editor's button and an agent's tool agree.
//
// A suggestion is made on the grid: photos in rows, in columns, or one large
// with the rest beside it, with the texts in a column or a band. Each is
// then scored on what it does to the photos.

import type { BookOp } from '../book/ops.js';
import { fillAt, roleOf, scopeOf } from '../book/places.js';
import type {
  AssetId,
  Book,
  Box,
  Place,
  Point,
  SlotContent,
  Slots,
  TextRole,
  TextStyle,
} from '../book/types.js';
import { type Grid, PAGE_GRID, SPREAD_GRID } from '../grid/grid.js';
import { coverImage, slotBox, templateArea } from '../layout/layout.js';
import { MM_PER_POINT, setText, type Typefaces } from '../layout/set-text.js';
import { templateIndex } from '../templates/builtin.js';
import type { Edge, SlotSpec, Template } from '../templates/types.js';

/** A photo to place. */
export interface SuggestPhoto {
  asset: AssetId;
  /**
   * How much the photo matters beside the others: one with 2 is given about
   * twice the area of one with 1. 1 when not said.
   */
  weight?: number;
  focus?: Point;
  zoom?: number;
  /** A caption of this photo's own, as Markdown: it goes under the photo, and the two are one figure. */
  caption?: string;
  /**
   * Show all of the photo: its slot takes the photo's own shape, from the top
   * left of the room it was given, and is never run to the paper's edge.
   */
  whole?: boolean;
}

/**
 * A text to place. A `caption` here is one for all the photos and goes under
 * them; a title, a heading or a description goes beside them.
 */
export interface SuggestText {
  markdown: string;
  /** `body` when not said. */
  role?: TextRole;
  /** A text style of the theme, where the role's own is not wanted. */
  style?: string;
}

export interface SuggestRequest {
  scope: 'page' | 'spread';
  /** For a page: which side of the fold it is on. `right` when not said. */
  side?: 'left' | 'right';
  /** In reading order. At most 16. */
  photos?: readonly (AssetId | SuggestPhoto)[];
  texts?: readonly SuggestText[];
  /** How many suggestions at most. 4 when not said. */
  count?: number;
  /** The fewest pixels per inch a photo should have: a layout that blows one up past it scores lower. */
  minPpi?: number;
  /** The faces the layout measures with, as for `layoutBook`. */
  typefaces?: Typefaces;
}

/**
 * How a suggestion's photos are arranged: in rows, in columns, in a grid
 * whose lines run through, or one large with the rest beside it. `text` is
 * one with no photos.
 */
export type Arrangement = 'rows' | 'columns' | 'grid' | 'hero' | 'text';

export interface Suggestion {
  /** A template of the book's own to be: its id is made from its slots. */
  template: Template;
  /** What fills it. */
  slots: Slots;
  /** 0 to 1; the list is sorted by it, best first. */
  score: number;
  /** What the score is made of, each 0 to 1. */
  parts: {
    /** How much of each photo is seen: 1 when none is cropped. */
    crop: number;
    /** How well each photo's share of the area matches its weight. */
    balance: number;
    /** How much of the area the photos fill. */
    cover: number;
    /** How few lines the photos' edges make: 1 for a grid, less the more they are staggered. */
    lines: number;
    /** On a spread: 1 unless a photo's focus point, or a sliver of it, is at the fold. */
    fold: number;
    /** The share of the photos that keep `minPpi`; 1 when none was asked. */
    ppi: number;
  };
  arrangement: Arrangement;
  /** Where the texts are, beside the photos. `around` is the first above them and the rest below. */
  text?: 'left' | 'right' | 'top' | 'bottom' | 'around';
  /** The photos run to the paper's edge. */
  bleed: boolean;
}

/** A rectangle in grid cells; halves and quarters are used. */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Photo {
  asset: AssetId;
  weight: number;
  aspect: number;
  pixels: { width: number; height: number };
  content: Pick<SuggestPhoto, 'focus' | 'zoom'>;
  caption?: SuggestText;
  whole: boolean;
}

const MAX_PHOTOS = 16;
const MAX_IN_ROW = 4;
const MAX_ROWS = 4;
/** The fewest cells a photo is ever given, each way. */
const MIN_CELLS = 2;
/** The fewest it is given while the page is not crowded: a quarter of the page's width. */
const ROOMY_CELLS = 3;
/** A photo that keeps less of itself than this is cut too hard. */
const HARD_CROP = 0.55;

const FALLBACK_STYLE: TextStyle = {
  font: 'body',
  size: 11,
  weight: 'regular',
  lineHeight: 1.45,
  align: 'start',
};

/**
 * Layouts for a page or a spread of this book's format and theme, best
 * first. Nothing in the book is changed: `suggestionOps` gives the
 * operations that set one. Throws `RangeError` for an asset the book does
 * not have, or more than 16 photos.
 */
export function suggestLayouts(book: Book, request: SuggestRequest): Suggestion[] {
  const photos: Photo[] = (request.photos ?? []).map((given) => {
    const one: SuggestPhoto = typeof given === 'string' ? { asset: given } : given;
    const asset = book.assets[one.asset];
    if (!asset) throw new RangeError(`No asset «${one.asset}».`);
    return {
      asset: asset.id,
      weight: one.weight !== undefined && one.weight > 0 ? one.weight : 1,
      aspect: asset.width / asset.height,
      pixels: { width: asset.width, height: asset.height },
      content: {
        ...(one.focus ? { focus: one.focus } : {}),
        ...(one.zoom !== undefined ? { zoom: one.zoom } : {}),
      },
      whole: one.whole === true,
      ...(one.caption && one.caption.trim() !== ''
        ? { caption: { markdown: one.caption, role: 'caption' as const } }
        : {}),
    };
  });
  if (photos.length > MAX_PHOTOS) {
    throw new RangeError(`A page takes at most ${MAX_PHOTOS} photos; ${photos.length} were given.`);
  }
  const texts = (request.texts ?? []).filter((text) => text.markdown.trim() !== '');
  if (photos.length === 0 && texts.length === 0) return [];

  const maker = new Maker(book, request, photos, texts);
  const candidates = maker.candidates();
  candidates.sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  return pick(candidates, request.count ?? 4);
}

/** How far under the best a suggestion may score and still be shown. */
const NEAR_BEST = 0.15;

/** Two suggestions whose slots are all within a cell of each other: one layout, to the eye. */
function alike(a: Suggestion, b: Suggestion): boolean {
  if (a.bleed !== b.bleed || a.template.slots.length !== b.template.slots.length) return false;
  const near = (one: number, other: number) => Math.abs(one - other) < 0.09;
  return a.template.slots.every((slot, index) => {
    const other = b.template.slots[index];
    return (
      other !== undefined &&
      slot.kind === other.kind &&
      near(slot.box.x, other.box.x) &&
      near(slot.box.y, other.box.y) &&
      near(slot.box.width, other.box.width) &&
      near(slot.box.height, other.box.height)
    );
  });
}

/**
 * The best first: one of each kind while other kinds are left, none that
 * looks like one already chosen, and none far under the best. Few and good
 * rather than many.
 */
function pick(sorted: readonly Suggestion[], count: number): Suggestion[] {
  const best = sorted[0]?.score ?? 0;
  const good = sorted.filter((one) => one.score >= best - NEAR_BEST);
  const chosen: Suggestion[] = [];
  const kinds = new Set<string>();
  const later: Suggestion[] = [];
  for (const one of good) {
    if (chosen.length >= count) break;
    if (chosen.some((other) => alike(one, other))) continue;
    const kind = `${one.arrangement}/${one.text ?? ''}/${one.bleed}`;
    if (kinds.has(kind)) later.push(one);
    else {
      kinds.add(kind);
      chosen.push(one);
    }
  }
  for (const one of later) {
    if (chosen.length >= count) break;
    if (!chosen.some((other) => alike(one, other))) chosen.push(one);
  }
  return chosen.slice(0, Math.max(0, count));
}

/** What a place holds now, as a request: its photos and texts in reading order. */
export function placeContent(
  book: Book,
  place: Place
): Pick<SuggestRequest, 'photos' | 'texts'> | undefined {
  const fill = fillAt(book, place);
  if (!fill) return undefined;
  const template = templateIndex([], book.templates).get(fill.template);
  const names = template ? template.slots.map((slot) => slot.name) : Object.keys(fill.slots);
  const photos: SuggestPhoto[] = [];
  const texts: SuggestText[] = [];
  const byName = new Map<string, SuggestPhoto>();
  for (const name of names) {
    const content = fill.slots[name];
    if (content?.kind !== 'photo') continue;
    const photo: SuggestPhoto = {
      asset: content.asset,
      ...(content.focus ? { focus: content.focus } : {}),
      ...(content.zoom !== undefined ? { zoom: content.zoom } : {}),
    };
    photos.push(photo);
    byName.set(name, photo);
  }
  for (const name of names) {
    const content = fill.slots[name];
    if (content?.kind !== 'text') continue;
    // A caption of one photo stays that photo's; a caption of several is the page's.
    const of = template?.slots.find((slot) => slot.name === name)?.captionOf;
    const own = of?.length === 1 && of[0] !== undefined ? byName.get(of[0]) : undefined;
    if (own && !content.style && own.caption === undefined) own.caption = content.markdown;
    else {
      texts.push({
        markdown: content.markdown,
        role: template ? roleOf(template, name) : 'body',
        ...(content.style ? { style: content.style } : {}),
      });
    }
  }
  return { photos, texts };
}

/**
 * Other layouts for what a page or a spread already holds. A place that is
 * blank, or is on the cover, gets none. Templates of the app's own are not
 * known here: a place set in one is read by its slots' names alone.
 */
export function suggestFor(
  book: Book,
  place: Place,
  options: Pick<SuggestRequest, 'count' | 'minPpi' | 'typefaces'> = {}
): Suggestion[] {
  if ('cover' in place) return [];
  const content = placeContent(book, place);
  if (!content) return [];
  const scope = scopeOf(place) === 'spread' ? 'spread' : 'page';
  const side =
    'page' in place ? (place.page === 'opening' ? 'right' : 'left') : (place.side ?? 'right');
  return suggestLayouts(book, { ...options, ...content, scope, side });
}

/**
 * The operations that set a suggestion at a place: its template is added to
 * the book's own, set, and filled.
 */
export function suggestionOps(at: Place, suggestion: Suggestion): BookOp[] {
  const ops: BookOp[] = [
    { op: 'addTemplate', template: suggestion.template },
    { op: 'setTemplate', at, template: suggestion.template.id },
  ];
  for (const spec of suggestion.template.slots) {
    const content = suggestion.slots[spec.name];
    const slot = { ...at, slot: spec.name };
    if (!content) ops.push({ op: 'clearSlot', at: slot });
    else if (content.kind === 'photo') {
      ops.push({
        op: 'placePhoto',
        at: slot,
        asset: content.asset,
        ...(content.focus ? { focus: content.focus } : {}),
        ...(content.zoom !== undefined ? { zoom: content.zoom } : {}),
      });
    } else {
      ops.push({
        op: 'setText',
        at: slot,
        markdown: content.markdown,
        ...(content.style ? { style: content.style } : {}),
      });
    }
  }
  return ops;
}

/** Whole and half cells that add up to `total`, as near the wanted shares as they can be. */
function apportion(shares: readonly number[], total: number, least: number): number[] | undefined {
  const STEP = 0.5;
  const units = Math.round(total / STEP);
  const min = Math.round(least / STEP);
  if (shares.length * min > units) return undefined;
  const sum = shares.reduce((a, b) => a + b, 0);
  const free = units - shares.length * min;
  const exact = shares.map((share) => (sum > 0 ? (share / sum) * units : units / shares.length));
  // What each is owed above the least, scaled to what is free.
  const above = exact.map((value) => Math.max(0, value - min));
  const aboveSum = above.reduce((a, b) => a + b, 0);
  const wanted = above.map((value) =>
    aboveSum > 0 ? (value / aboveSum) * free : free / shares.length
  );
  const given = wanted.map((value) => Math.floor(value));
  let left = free - given.reduce((a, b) => a + b, 0);
  const order = wanted
    .map((value, index) => ({ rest: value - Math.floor(value), index }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    given[index] = (given[index] ?? 0) + 1;
    left -= 1;
  }
  const cells = given.map((value) => value + min);
  // Shares that are all but equal are made equal: one line less to look at.
  const most = Math.max(...cells);
  const fewest = Math.min(...cells);
  if (most - fewest === 1 && units % cells.length === 0) {
    return cells.map(() => (units / cells.length) * STEP);
  }
  return cells.map((value) => value * STEP);
}

/** Every way to cut `n` in order into runs of 1 to 4, in at most 4 runs. */
function compositions(n: number): number[][] {
  const out: number[][] = [];
  const walk = (left: number, parts: number[]) => {
    if (left === 0) {
      out.push(parts);
      return;
    }
    if (parts.length >= MAX_ROWS) return;
    for (let size = 1; size <= Math.min(MAX_IN_ROW, left); size++) {
      walk(left - size, [...parts, size]);
    }
  };
  walk(n, []);
  return out;
}

/** A short name for a template made of these slots: the same slots, the same name. */
function nameOf(scope: string, slots: readonly SlotSpec[]): string {
  const text = `${scope}|${JSON.stringify(slots)}`;
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b + code, 0x85ebca6b) >>> 0;
  }
  return `auto-${a.toString(36)}${b.toString(36)}`;
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

type TextSide = 'left' | 'right' | 'top' | 'bottom' | 'around';

/** A text with the slot it gets. */
interface PlacedText {
  rect: Rect;
  role: TextRole;
  text: SuggestText;
}

/** One way to seat the texts, and what is left for the photos. */
interface TextPlan {
  side?: TextSide;
  texts: PlacedText[];
  /** The caption under the photos, taken from the photos' rectangle when it is laid out. */
  caption?: SuggestText;
  photos?: Rect;
}

class Maker {
  private readonly grid: Grid;
  private readonly area: Box;
  private readonly paper: Box;
  private readonly cell: { w: number; h: number };
  private readonly captions: SuggestText[];
  private readonly main: SuggestText[];
  private readonly seen = new Set<string>();
  /** The fewest cells a photo gets here, each way. */
  private readonly least: number;

  constructor(
    private readonly book: Book,
    private readonly request: SuggestRequest,
    private readonly photos: Photo[],
    texts: SuggestText[]
  ) {
    this.grid = request.scope === 'spread' ? SPREAD_GRID : PAGE_GRID;
    this.least = photos.length <= 6 ? ROOMY_CELLS : MIN_CELLS;
    const { area, paper } = templateArea(book.format, request.scope, request.side ?? 'right');
    this.area = area;
    this.paper = paper;
    this.cell = { w: area.width / this.grid.columns, h: area.height / this.grid.rows };
    // One caption goes under the photos; with no photos, or a second caption, it is a text like the others.
    const caption = photos.length > 0 ? texts.find((text) => text.role === 'caption') : undefined;
    this.captions = caption ? [caption] : [];
    this.main = texts.filter((text) => text !== caption);
  }

  candidates(): Suggestion[] {
    const out: Suggestion[] = [];
    for (const plan of this.textPlans()) {
      if (!plan.photos) {
        const made = this.build('text', plan, [], false);
        if (made) out.push(made);
        continue;
      }
      // Photos with captions stay inside the margins: a caption cannot follow one to the paper's edge.
      const captioned = plan.caption !== undefined || this.photos.some((one) => one.caption);
      for (const bleed of captioned ? [false] : [false, true]) {
        const region = this.withCaption(plan);
        if (!region) continue;
        for (const { arrangement, rects } of this.arrangements(region.photos)) {
          const made = this.build(arrangement, { ...plan, texts: region.texts }, rects, bleed);
          if (made) out.push(made);
        }
      }
    }
    return out;
  }

  /** How many rows a text needs at a width in cells, in half rows. */
  private rowsFor(text: SuggestText, columns: number, step = 0.5): number {
    const style = this.style(text);
    const set = setText(
      text.markdown,
      { width: columns * this.cell.w, height: 100000 },
      style,
      this.book.theme,
      this.request.typefaces ? { typefaces: this.request.typefaces } : {}
    );
    const last = set.lines[set.lines.length - 1];
    if (!last) return step;
    const height = last.y + set.font.size * set.font.lineHeight * MM_PER_POINT;
    return Math.max(step, Math.ceil(height / this.cell.h / step) * step);
  }

  private style(text: SuggestText): TextStyle {
    const theme = this.book.theme.text;
    return (
      (text.style ? theme[text.style] : undefined) ??
      theme[text.role ?? 'body'] ??
      theme.body ??
      FALLBACK_STYLE
    );
  }

  /**
   * The texts one under another from a top; undefined when they do not fit.
   * A title or a heading stands close over the text it heads: its box is cut
   * to a quarter row and the text follows at once. Other texts have half a
   * row between them.
   */
  private stack(
    x: number,
    y: number,
    w: number,
    room: number,
    texts: readonly SuggestText[] = this.main
  ): PlacedText[] | undefined {
    const placed: PlacedText[] = [];
    let top = y;
    texts.forEach((text, index) => {
      const heads = (text.role === 'title' || text.role === 'heading') && index < texts.length - 1;
      const h = this.rowsFor(text, w, heads ? 0.25 : 0.5);
      placed.push({ rect: { x, y: top, w, h }, role: text.role ?? 'body', text });
      top += h + (heads ? 0 : 0.5);
    });
    const last = placed[placed.length - 1];
    if (last && last.rect.y + last.rect.h > y + room + 1e-9) return undefined;
    return placed;
  }

  private textPlans(): TextPlan[] {
    const { columns: C, rows: R } = this.grid;
    const spread = this.request.scope === 'spread';
    const caption = this.captions[0];
    const base = caption ? { caption } : {};
    if (this.main.length === 0) {
      return [{ ...base, texts: [], photos: { x: 0, y: 0, w: C, h: R } }];
    }
    const plans: TextPlan[] = [];
    // How far down a stack of texts reaches, in whole half rows: what is beside it starts on the grid.
    const height = (texts: PlacedText[]) => {
      const last = texts[texts.length - 1];
      return last ? Math.ceil((last.rect.y + last.rect.h) * 2 - 1e-9) / 2 : 0;
    };

    if (this.photos.length === 0) {
      // Texts alone: a column from the left margin, full or at a narrower
      // measure, standing at the head of the page or at its foot.
      const columns = spread
        ? [
            { x: 0, w: 10 },
            { x: 12, w: 10 },
          ]
        : [
            { x: 0, w: 12 },
            { x: 0, w: 8 },
          ];
      for (const { x, w } of columns) {
        const top = this.stack(x, 0, w, R);
        if (!top) continue;
        plans.push({ texts: top });
        const down = Math.floor((R - height(top)) * 2) / 2;
        if (down >= 1) {
          plans.push({
            texts: top.map((one) => ({ ...one, rect: { ...one.rect, y: one.rect.y + down } })),
          });
        }
      }
      return plans;
    }

    // Beside the photos: a column of text, one column of air, then the photos.
    // On a spread a text column keeps a column clear of the fold.
    const widths = spread ? [7, 11] : [4, 6];
    for (const w of widths) {
      for (const side of ['left', 'right'] as const) {
        const taken = spread && w === 11 ? 12 : w + 1;
        const x = side === 'left' ? 0 : C - w;
        const texts = this.stack(x, 0, w, R);
        if (!texts) continue;
        plans.push({
          ...base,
          side,
          texts,
          photos: { x: side === 'left' ? taken : 0, y: 0, w: C - taken, h: R },
        });
      }
    }
    // Above or below: a band as tall as the texts need, half a row of air.
    const band = this.stack(0, 0, spread ? 11 : C, R);
    if (band) {
      const h = height(band);
      const left = R - h - 0.5;
      if (left >= 4) {
        plans.push({
          ...base,
          side: 'top',
          texts: band,
          photos: { x: 0, y: h + 0.5, w: C, h: left },
        });
        plans.push({
          ...base,
          side: 'bottom',
          texts: band.map((one) => ({ ...one, rect: { ...one.rect, y: one.rect.y + left + 0.5 } })),
          photos: { x: 0, y: 0, w: C, h: left },
        });
      }
    }
    // A title above the photos and what says more about them below.
    const [first, ...rest] = this.main;
    if (first && rest.length > 0 && (first.role === 'title' || first.role === 'heading')) {
      const w = spread ? 11 : C;
      const above = this.stack(0, 0, w, R, [first]);
      const below = this.stack(0, 0, w, R, rest);
      if (above && below) {
        const top = height(above);
        const foot = height(below);
        const left = R - top - foot - 1;
        if (left >= 4) {
          const down = R - foot;
          plans.push({
            ...base,
            side: 'around',
            texts: [
              ...above,
              ...below.map((one) => ({ ...one, rect: { ...one.rect, y: one.rect.y + down } })),
            ],
            photos: { x: 0, y: top + 0.5, w: C, h: left },
          });
        }
      }
    }
    return plans;
  }

  /** Takes the caption's rows off the foot of the photos' rectangle. */
  private withCaption(plan: TextPlan): { photos: Rect; texts: PlacedText[] } | undefined {
    const photos = plan.photos;
    if (!photos) return undefined;
    if (!plan.caption) return { photos, texts: plan.texts };
    const h = this.rowsFor(plan.caption, photos.w);
    if (photos.h - h < MIN_CELLS) return undefined;
    const rect = { x: photos.x, y: photos.y + photos.h - h, w: photos.w, h };
    return {
      photos: { ...photos, h: photos.h - h },
      texts: [...plan.texts, { rect, role: 'caption', text: plan.caption }],
    };
  }

  /** Ways to seat the photos, in order, in a rectangle of cells. */
  private arrangements(region: Rect): { arrangement: Arrangement; rects: Rect[] }[] {
    const photos = this.photos;
    const n = photos.length;
    const out: { arrangement: Arrangement; rects: Rect[] }[] = [];
    // How wide a photo wants to be beside its neighbours: its shape, and more for one that weighs more.
    const wide = (photo: Photo, mean: number) => photo.aspect * Math.sqrt(photo.weight / mean);
    const meanOf = (group: Photo[]) =>
      group.reduce((sum, one) => sum + one.weight, 0) / group.length;

    for (const parts of compositions(n)) {
      const groups: Photo[][] = [];
      let from = 0;
      for (const size of parts) {
        groups.push(photos.slice(from, from + size));
        from += size;
      }

      // Rows: each row as tall as its photos want at the full width.
      const heights = apportion(
        groups.map((group) => {
          const mean = meanOf(group);
          return Math.sqrt(mean) / group.reduce((sum, one) => sum + wide(one, mean), 0);
        }),
        region.h,
        this.least
      );
      if (heights) {
        const rects: Rect[] = [];
        let y = region.y;
        let ok = true;
        groups.forEach((group, index) => {
          const mean = meanOf(group);
          const widths = apportion(
            group.map((one) => wide(one, mean)),
            region.w,
            this.least
          );
          const h = heights[index] ?? 0;
          if (!widths) ok = false;
          else {
            let x = region.x;
            for (const w of widths) {
              rects.push({ x, y, w, h });
              x += w;
            }
          }
          y += h;
        });
        if (ok) out.push({ arrangement: 'rows', rects });

        // A grid: rows of the same number share their columns, so every line runs through.
        const across = parts[0] ?? 0;
        if (groups.length > 1 && across > 1 && parts.every((size) => size === across)) {
          const shares = Array.from({ length: across }, (_, column) =>
            groups.reduce((sum, group) => {
              const one = group[column];
              return one ? sum + wide(one, meanOf(group)) : sum;
            }, 0)
          );
          const widths = apportion(shares, region.w, this.least);
          if (widths) {
            const grid: Rect[] = [];
            let top = region.y;
            for (const h of heights) {
              let x = region.x;
              for (const w of widths) {
                grid.push({ x, y: top, w, h });
                x += w;
              }
              top += h;
            }
            out.push({ arrangement: 'grid', rects: grid });
          }
        }
      }

      // Columns: the same, turned.
      const tall = (photo: Photo, mean: number) => Math.sqrt(photo.weight / mean) / photo.aspect;
      const widths = apportion(
        groups.map((group) => {
          const mean = meanOf(group);
          return Math.sqrt(mean) / group.reduce((sum, one) => sum + tall(one, mean), 0);
        }),
        region.w,
        this.least
      );
      if (widths && n > 1) {
        const rects: Rect[] = [];
        let x = region.x;
        let ok = true;
        groups.forEach((group, index) => {
          const mean = meanOf(group);
          const heightsIn = apportion(
            group.map((one) => tall(one, mean)),
            region.h,
            this.least
          );
          const w = widths[index] ?? 0;
          if (!heightsIn) ok = false;
          else {
            let y = region.y;
            for (const h of heightsIn) {
              rects.push({ x, y, w, h });
              y += h;
            }
          }
          x += w;
        });
        if (ok) out.push({ arrangement: 'columns', rects });
      }
    }

    // One large, the rest in a line beside it: the one that weighs most, the first of them.
    if (n >= 3 && n - 1 <= 5) {
      const hero = photos.reduce(
        (best, one, index) => (one.weight > (photos[best]?.weight ?? 0) ? index : best),
        0
      );
      const rest = photos.filter((_, index) => index !== hero);
      for (const share of [1 / 2, 2 / 3]) {
        for (const where of ['left', 'right', 'top', 'bottom'] as const) {
          const across = where === 'left' || where === 'right';
          const total = across ? region.w : region.h;
          const big = Math.round(total * share * 2) / 2;
          const small = total - big;
          if (big < this.least || small < this.least) continue;
          const line = apportion(
            rest.map((one) => (across ? 1 / one.aspect : one.aspect)),
            across ? region.h : region.w,
            this.least
          );
          if (!line) continue;
          const first = where === 'left' || where === 'top';
          const heroRect: Rect = across
            ? { x: first ? region.x : region.x + small, y: region.y, w: big, h: region.h }
            : { x: region.x, y: first ? region.y : region.y + small, w: region.w, h: big };
          const others: Rect[] = [];
          let at = across ? region.y : region.x;
          for (const size of line) {
            others.push(
              across
                ? { x: first ? region.x + big : region.x, y: at, w: small, h: size }
                : { x: at, y: first ? region.y + big : region.y, w: size, h: small }
            );
            at += size;
          }
          // Back in the photos' own order: slot n is photo n.
          const rects: Rect[] = [];
          let next = 0;
          photos.forEach((_, index) => {
            if (index === hero) rects.push(heroRect);
            else {
              const other = others[next];
              if (other) rects.push(other);
              next += 1;
            }
          });
          out.push({ arrangement: 'hero', rects });
        }
      }
    }
    return out;
  }

  /** A template and its score from rectangles of cells; undefined for one already made. */
  /**
   * The room of a photo shown whole, cut to the photo's own shape from its
   * top left, with its caption moved up under it.
   */
  private wholeOf(
    photo: Photo,
    { shown, caption }: { shown: Rect; caption?: Rect }
  ): { shown: Rect; caption?: Rect } {
    const { w: cellW, h: cellH } = this.cell;
    const { columns, rows } = this.grid;
    // A photo's slot is drawn half a gap in from every edge that is inside the area.
    const half = this.book.theme.gap / 2;
    const edge = (inside: boolean) => (inside ? half : 0);
    const left = edge(shown.x > 0);
    const top = edge(shown.y > 0);
    const width = shown.w * cellW - left - edge(shown.x + shown.w < columns);
    const height = shown.h * cellH - top - edge(shown.y + shown.h < rows);
    if (width <= 0 || height <= 0) return { shown, ...(caption ? { caption } : {}) };
    if (width / height > photo.aspect) {
      const w = Math.min(shown.w, (height * photo.aspect + left + half) / cellW);
      return { shown: { ...shown, w }, ...(caption ? { caption: { ...caption, w } } : {}) };
    }
    const h = Math.min(shown.h, (width / photo.aspect + top + half) / cellH);
    return {
      shown: { ...shown, h },
      ...(caption ? { caption: { ...caption, y: shown.y + h } } : {}),
    };
  }

  private build(
    arrangement: Arrangement,
    plan: TextPlan,
    rects: readonly Rect[],
    bleed: boolean
  ): Suggestion | undefined {
    const { columns: C, rows: R } = this.grid;
    const box = (rect: Rect): Box => ({
      x: round(rect.x / C),
      y: round(rect.y / R),
      width: round(rect.w / C),
      height: round(rect.h / R),
    });
    const hasCaption = plan.texts.some(
      (one) => one.role === 'caption' && one.text === plan.caption
    );
    const own = this.ownCaptions(rects);
    if (!own) return undefined;
    const slots: Slots = {};
    const photoSlots: SlotSpec[] = [];
    /** The photos, each with its own caption after it: a pair is one figure. */
    const figures: SlotSpec[] = [];
    rects.forEach((rect, index) => {
      const photo = this.photos[index];
      if (!photo) return;
      const fitted = own[index] ?? { shown: rect };
      const { shown, caption } = photo.whole ? this.wholeOf(photo, fitted) : fitted;
      const edges: Edge[] = [];
      if (bleed && !photo.whole) {
        if (shown.y <= 1e-9) edges.push('top');
        if (shown.x + shown.w >= C - 1e-9) edges.push('right');
        // A photo over a caption stays above it.
        if (shown.y + shown.h >= R - 1e-9 && !hasCaption) edges.push('bottom');
        if (shown.x <= 1e-9) edges.push('left');
      }
      const name = `photo-${index + 1}`;
      const spec: SlotSpec = {
        name,
        kind: 'photo',
        box: box(shown),
        ...(edges.length > 0 ? { bleeds: edges } : {}),
      };
      photoSlots.push(spec);
      figures.push(spec);
      slots[name] = { kind: 'photo', asset: photo.asset, ...photo.content };
      if (caption && photo.caption) {
        const captionName = `caption-${index + 1}`;
        figures.push({
          name: captionName,
          kind: 'text',
          role: 'caption',
          captionOf: [name],
          box: box(caption),
        });
        slots[captionName] = { kind: 'text', markdown: photo.caption.markdown };
      }
    });
    if (bleed && !photoSlots.some((slot) => slot.bleeds)) return undefined;

    const textSlots: SlotSpec[] = [];
    let captionSlot: SlotSpec | undefined;
    let count = 0;
    for (const placed of plan.texts) {
      const isCaption = placed.text === plan.caption;
      const name = isCaption ? 'caption' : `text-${++count}`;
      const spec: SlotSpec = {
        name,
        kind: 'text',
        role: placed.role,
        box: box(placed.rect),
        ...(isCaption ? { captionOf: photoSlots.map((slot) => slot.name) } : {}),
      };
      if (isCaption) captionSlot = spec;
      else textSlots.push(spec);
      const content: SlotContent = {
        kind: 'text',
        markdown: placed.text.markdown,
        ...(placed.text.style ? { style: placed.text.style } : {}),
      };
      slots[name] = content;
    }
    // Reading order: a text above or to the left is read before the photos.
    const figure = captionSlot ? [...figures, captionSlot] : figures;
    const before = plan.side === 'top' || plan.side === 'left';
    const [title, ...others] = textSlots;
    const all =
      plan.side === 'around' && title
        ? [title, ...figure, ...others]
        : before
          ? [...textSlots, ...figure]
          : [...figure, ...textSlots];

    const signature = JSON.stringify(all);
    if (this.seen.has(signature)) return undefined;
    this.seen.add(signature);

    const { parts, penalty } = this.score(photoSlots);
    const score =
      this.photos.length === 0
        ? 0.5
        : Math.max(
            0,
            0.35 * parts.crop +
              0.15 * parts.balance +
              0.15 * parts.cover +
              0.15 * parts.lines +
              0.1 * parts.fold +
              0.1 * parts.ppi -
              penalty
          );
    return {
      template: { id: nameOf(this.request.scope, all), scope: this.request.scope, slots: all },
      slots,
      score: round(score),
      parts,
      arrangement,
      ...(plan.side && this.photos.length > 0 ? { text: plan.side } : {}),
      bleed,
    };
  }

  /**
   * Room for the photos' own captions: each is taken off the foot of its
   * photo's rectangle. Every photo that ends on the same line as a captioned
   * one, with a caption or without, ends as much higher: the line stays
   * straight across the page, and the captions start level. Undefined when a
   * caption leaves a photo too little.
   */
  private ownCaptions(rects: readonly Rect[]): { shown: Rect; caption?: Rect }[] | undefined {
    const { columns: C } = this.grid;
    // A caption stops half a cell short of its neighbour's, unless it is the last on its line.
    const width = (rect: Rect) =>
      rect.x + rect.w >= C - 1e-9 || rect.w <= 2.5 ? rect.w : rect.w - 0.5;
    const need = rects.map((rect, index) => {
      const caption = this.photos[index]?.caption;
      return caption ? this.rowsFor(caption, width(rect)) : 0;
    });
    if (need.every((rows) => rows === 0)) return rects.map((shown) => ({ shown }));
    const out: { shown: Rect; caption?: Rect }[] = [];
    for (const [index, rect] of rects.entries()) {
      const level = rects.reduce(
        (most, other, at) =>
          Math.abs(other.y + other.h - (rect.y + rect.h)) < 1e-9
            ? Math.max(most, need[at] ?? 0)
            : most,
        0
      );
      if (level === 0) {
        out.push({ shown: rect });
        continue;
      }
      if (rect.h - level < MIN_CELLS) return undefined;
      const shown = { ...rect, h: rect.h - level };
      out.push(
        (need[index] ?? 0) > 0
          ? { shown, caption: { x: rect.x, y: rect.y + shown.h, w: width(rect), h: level } }
          : { shown }
      );
    }
    return out;
  }

  private score(photoSlots: readonly SlotSpec[]): { parts: Suggestion['parts']; penalty: number } {
    const { photos, area, paper } = this;
    if (photos.length === 0) {
      return { parts: { crop: 1, balance: 1, cover: 0, lines: 1, fold: 1, ppi: 1 }, penalty: 0 };
    }
    const { format, theme } = this.book;
    const fold = format.width;
    const near = format.gutter + format.safe;
    const weights = photos.reduce((sum, one) => sum + one.weight, 0);
    const boxes = photoSlots.map((spec) => slotBox(spec, area, paper, theme.gap));
    const areas = boxes.map((box) => box.width * box.height);
    const total = areas.reduce((a, b) => a + b, 0);

    let crop = 0;
    let off = 0;
    let folds = 0;
    let sharp = 0;
    let hard = false;
    let slivers = false;
    photos.forEach((photo, index) => {
      const box = boxes[index];
      if (!box || box.width <= 0 || box.height <= 0) return;
      const shape = box.width / box.height;
      const kept = Math.min(shape / photo.aspect, photo.aspect / shape);
      if (kept < HARD_CROP) hard = true;
      crop += (photo.weight / weights) * kept;
      off += Math.abs((areas[index] ?? 0) / total - photo.weight / weights);
      const placed = coverImage(box, photo.pixels, photo.content);
      if (this.request.minPpi === undefined || placed.ppi >= this.request.minPpi) sharp += 1;
      const crosses =
        this.request.scope === 'spread' && box.x < fold - 1e-6 && box.x + box.width > fold + 1e-6;
      if (!crosses) folds += 1;
      else if (Math.abs(placed.focus.x - fold) < near) folds += 0.3;
      else {
        // Over the fold goes a large photo, with a good part of it on each page.
        const sliver = Math.min(fold - box.x, box.x + box.width - fold) / box.width;
        const poor = sliver < 0.25 || box.width < fold * 0.6;
        if (poor) slivers = true;
        folds += poor ? 0.5 : 1;
      }
    });
    // Straight lines: the fewer places an edge is at, the calmer the page. A
    // grid of the photos has the fewest there can be.
    const edges = (values: number[]) =>
      new Set(values.map((value) => Math.round(value * 1e4))).size;
    const lines =
      edges(photoSlots.flatMap(({ box }) => [box.x, box.x + box.width])) +
      edges(photoSlots.flatMap(({ box }) => [box.y, box.y + box.height]));
    const fewest = Math.ceil(2 * Math.sqrt(photos.length)) + 2;
    return {
      parts: {
        crop: round(crop),
        balance: round(1 - off / 2),
        cover: round(Math.min(1, total / (area.width * area.height))),
        lines: round(Math.min(1, fewest / lines)),
        fold: round(folds / photos.length),
        ppi: round(sharp / photos.length),
      },
      // What no good layout does: cut a photo hard, or leave a sliver of one over the fold.
      penalty: (hard ? 0.2 : 0) + (slivers ? 0.2 : 0),
    };
  }
}
