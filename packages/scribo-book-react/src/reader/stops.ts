import type { BookLayout } from '@eventuras/scribo-book-core/layout';

/** One thing a reader stops at: a cover, a page, or two facing pages. */
export interface BookStop {
  /** Its address: `front`, `p1`, `p2-3`, `back`. Stable for a book of the same length. */
  key: string;
  kind: 'front' | 'pages' | 'back';
  /** The page numbers shown; none for a cover. */
  pages: number[];
}

/**
 * The stops of a book from front cover to back cover. In spreads, page 1 and
 * the last page stand alone, as they do in the book, and the pages between
 * come two and two. One by one, every page is a stop.
 */
export function bookStops(layout: BookLayout, pages: 'spread' | 'single'): BookStop[] {
  const stops: BookStop[] = [{ key: 'front', kind: 'front', pages: [] }];
  const total = layout.pages.length;
  for (let number = 1; number <= total; number++) {
    const facing = pages === 'spread' && number % 2 === 0 && number < total;
    if (facing) {
      stops.push({ key: `p${number}-${number + 1}`, kind: 'pages', pages: [number, number + 1] });
      number += 1;
    } else {
      stops.push({ key: `p${number}`, kind: 'pages', pages: [number] });
    }
  }
  stops.push({ key: 'back', kind: 'back', pages: [] });
  return stops;
}

/** The stop a page is at, for a link from an outline. */
export function stopOfPage(stops: readonly BookStop[], page: number): BookStop | undefined {
  return stops.find((stop) => stop.pages.includes(page));
}

/**
 * Where an address leads among these stops. An address from the other way of
 * showing pages (`p2-3` among single pages, `p3` among spreads) leads to the
 * stop with its first page, so a reader keeps their place when the window
 * narrows. An address that leads nowhere is the front cover.
 */
export function stopIndex(stops: readonly BookStop[], key: string | undefined): number {
  if (key === undefined) return 0;
  const exact = stops.findIndex((stop) => stop.key === key);
  if (exact >= 0) return exact;
  const page = /^p(\d+)/.exec(key);
  if (page) {
    const index = stops.findIndex((stop) => stop.pages.includes(Number(page[1])));
    if (index >= 0) return index;
  }
  return 0;
}
