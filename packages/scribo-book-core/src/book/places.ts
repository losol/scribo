// Where a place is in a book: the template and the slots filled there.

import type { Template, TemplateScope } from '../templates/types.js';
import type { Book, PageFill, Place, Slots, TemplateId } from './types.js';

/** What a place holds: a template's id and its slots. Undefined for a blank place. */
export function fillAt(book: Book, place: Place): PageFill | undefined {
  if ('page' in place) return place.page === 'opening' ? book.opening : book.closing;
  if ('cover' in place) {
    const cover = book.cover;
    if (place.cover === 'sheet') {
      return cover.kind === 'sheet' ? { template: cover.template, slots: cover.slots } : undefined;
    }
    return cover.kind === 'panels' ? cover[place.cover] : undefined;
  }
  const spread = book.spreads.find((candidate) => candidate.id === place.spread);
  if (!spread) return undefined;
  if (place.side === undefined) {
    return spread.kind === 'spread'
      ? { template: spread.template, slots: spread.slots }
      : undefined;
  }
  return spread.kind === 'pages' ? spread[place.side] : undefined;
}

/** The scope a template must have to be set at a place. */
export function scopeOf(place: Place): TemplateScope {
  if ('page' in place) return 'page';
  if ('cover' in place) {
    if (place.cover === 'sheet') return 'cover';
    return place.cover === 'spine' ? 'spine' : 'page';
  }
  return place.side === undefined ? 'spread' : 'page';
}

/** A filled place of a book, in reading order. */
export interface FilledPlace {
  place: Place;
  template: TemplateId;
  slots: Slots;
}

/**
 * Every filled place inside the book, in reading order: the opening page,
 * each spread (the whole of it, or its left page and then its right), and the
 * closing page. The cover is not among them; see `coverPlaces`.
 */
export function insidePlaces(book: Book): FilledPlace[] {
  const places: FilledPlace[] = [];
  const add = (place: Place, fill: PageFill | undefined) => {
    if (fill) places.push({ place, template: fill.template, slots: fill.slots });
  };
  add({ page: 'opening' }, book.opening);
  for (const spread of book.spreads) {
    if (spread.kind === 'spread') add({ spread: spread.id }, spread);
    else {
      add({ spread: spread.id, side: 'left' }, spread.left);
      add({ spread: spread.id, side: 'right' }, spread.right);
    }
  }
  add({ page: 'closing' }, book.closing);
  return places;
}

/** The filled places of the cover: the sheet, or the front, the spine and the back. */
export function coverPlaces(book: Book): FilledPlace[] {
  const cover = book.cover;
  if (cover.kind === 'sheet') {
    return [{ place: { cover: 'sheet' }, template: cover.template, slots: cover.slots }];
  }
  const places: FilledPlace[] = [];
  for (const panel of ['front', 'spine', 'back'] as const) {
    const fill = cover[panel];
    if (fill) places.push({ place: { cover: panel }, template: fill.template, slots: fill.slots });
  }
  return places;
}

/** Every filled place: the cover first, then the inside. */
export function allPlaces(book: Book): FilledPlace[] {
  return [...coverPlaces(book), ...insidePlaces(book)];
}

/** How many slots show each asset. */
export function assetUse(book: Book): Map<string, number> {
  const use = new Map<string, number>();
  for (const { slots } of allPlaces(book)) {
    for (const content of Object.values(slots)) {
      if (content.kind === 'photo') use.set(content.asset, (use.get(content.asset) ?? 0) + 1);
    }
  }
  return use;
}

/** The text slot's role, as its template says: `body` when it says none. */
export function roleOf(template: Template, slot: string) {
  return template.slots.find((spec) => spec.name === slot)?.role ?? 'body';
}
