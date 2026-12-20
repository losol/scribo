// A whole book from a pile of photos: which are left out, which sections the
// rest fall in, and which share a page. Each page is then laid out by
// `suggestLayouts`. Nothing here is random: the same photos and options give
// the same plan.

import type { BookOp } from '../book/ops.js';
import type { AssetId, Book, Point } from '../book/types.js';
import { suggestionOps, suggestLayouts } from '../suggest/suggest.js';

/** A photo for the book, with what a person has said about it. */
export interface PlanPhoto {
  asset: AssetId;
  /**
   * When it was taken, ISO 8601; the asset's `takenAt` when not said. Read as
   * the clock on the wall where it was taken: an offset is not applied.
   */
  takenAt?: string;
  /**
   * 0 leaves the photo out. 1 to 5 say how much it matters: more stars give
   * it more of its page, and 5 gives it a page of its own. 3 when not said.
   */
  stars?: number;
  /** What the person wrote about it: its caption, as Markdown. */
  caption?: string;
  /** Themes it belongs to: «woodwork», «Roskilde». */
  tags?: readonly string[];
  /** Show all of it, uncropped: a screenshot, a note, a map. */
  whole?: boolean;
  focus?: Point;
}

/** A stretch of days with a name: a trip, a birthday. */
export interface PlanEvent {
  title: string;
  /** The first day, `YYYY-MM-DD`. */
  from: string;
  /** The last day, the same as `from` when left out. */
  to?: string;
}

export interface PlanOptions {
  /**
   * `chronological` (when not said): by month, with busy days and named
   * events as sections of their own. `mixed`: the same, but each tag in
   * `gather` takes its photos from the whole book into one section.
   * `themes`: a section for each tag, and months for photos with none.
   */
  order?: 'chronological' | 'mixed' | 'themes';
  /** The tags that make sections, in `mixed` and `themes`. Every tag, in `themes`, when not said. */
  gather?: readonly string[];
  /** Named stretches of days; their photos make a section under the name. */
  events?: readonly PlanEvent[];
  /** How full a page is: about 2, 4 or 8 photos of three stars. `normal` when not said. */
  density?: 'airy' | 'normal' | 'dense';
  /** Aim for about this many pages instead of a density. */
  pages?: number;
  /** A day with at least this many photos is a section of its own, with the busy days next to it. 6 when not said. */
  busyDay?: number;
}

/** What a section gathers. */
export type SectionKind = 'month' | 'event' | 'days' | 'tag' | 'undated';

export interface PlanPage {
  /** In the order they are placed. */
  photos: PlanPhoto[];
  /** The section's title, on its first page. */
  heading?: string;
}

export interface PlanSection {
  /** Stable for the same content: `month-2026-07`, `tag-woodwork`, `event-2026-07-19`. */
  id: string;
  kind: SectionKind;
  title: string;
  /** For `days` and `month`, the title was made from dates, not given: an editor may ask for a better one. */
  guessed: boolean;
  pages: PlanPage[];
}

export interface BookPlan {
  sections: PlanSection[];
  /** Photos with no stars, left out. */
  leftOut: AssetId[];
  /** How many pages the sections make. */
  pages: number;
}

const DEFAULT_STARS = 3;
/** A photo with this many stars has a page to itself. */
const OWN_PAGE = 5;
/** What a page holds, in stars, and how many photos at most. */
const DENSITY = { airy: 6, normal: 12, dense: 24 } as const;
const countCap = (room: number) => Math.max(2, Math.min(12, Math.ceil(room / 2.4)));

interface Dated {
  photo: PlanPhoto;
  /** Milliseconds of the wall clock, or undefined when no date is known. */
  time: number | undefined;
  /** `YYYY-MM-DD`. */
  day: string | undefined;
  stars: number;
  /** Width over height. */
  aspect: number;
  index: number;
}

/** The wall-clock time in an ISO string, whatever offset follows it. */
function wallClock(iso: string | undefined): { time: number; day: string } | undefined {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return undefined;
  const [, year, month, date, hour = '12', minute = '0', second = '0'] = match;
  const time = Date.UTC(+(year ?? 0), +(month ?? 1) - 1, +(date ?? 1), +hour, +minute, +second);
  if (Number.isNaN(time)) return undefined;
  return { time, day: `${year}-${month}-${date}` };
}

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.round((wallClock(day)?.time ?? 0) / DAY_MS);

function formatter(language: string | undefined, options: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(language ?? 'en', { ...options, timeZone: 'UTC' });
  } catch {
    return new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' });
  }
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

interface Draft {
  id: string;
  kind: SectionKind;
  title: string;
  guessed: boolean;
  photos: Dated[];
  /** Where it stands in the book. */
  at: number;
}

/**
 * Plans a book: leaves out photos with no stars, sorts the rest into
 * sections, and shares each section's photos between pages. The book gives
 * the assets (their sizes and dates) and the language of the titles.
 */
export function planBook(
  book: Book,
  photos: readonly PlanPhoto[],
  options: PlanOptions = {}
): BookPlan {
  const leftOut: AssetId[] = [];
  const kept: Dated[] = [];
  photos.forEach((photo, index) => {
    const asset = book.assets[photo.asset];
    if (!asset) throw new RangeError(`No asset «${photo.asset}».`);
    const stars = Math.max(0, Math.min(5, Math.round(photo.stars ?? DEFAULT_STARS)));
    if (stars === 0) {
      leftOut.push(photo.asset);
      return;
    }
    const when = wallClock(photo.takenAt ?? asset.takenAt);
    kept.push({
      photo,
      time: when?.time,
      day: when?.day,
      stars,
      aspect: asset.width / asset.height,
      index,
    });
  });
  // By time; photos with no date keep the order they were given in, last.
  kept.sort((a, b) => {
    if (a.time === undefined || b.time === undefined) {
      if (a.time === b.time) return a.index - b.index;
      return a.time === undefined ? 1 : -1;
    }
    return a.time - b.time || a.index - b.index;
  });

  const drafts = sections(book, kept, options);
  const room = roomFor(drafts, options);
  const planned = drafts.map((draft) => finish(draft, room));
  return {
    sections: planned,
    leftOut,
    pages: planned.reduce((sum, section) => sum + section.pages.length, 0),
  };
}

function sections(book: Book, kept: readonly Dated[], options: PlanOptions): Draft[] {
  const order = options.order ?? 'chronological';
  const drafts = new Map<string, Draft>();
  const into = (
    id: string,
    kind: SectionKind,
    title: string,
    guessed: boolean,
    one: Dated,
    at: number
  ) => {
    const draft = drafts.get(id) ?? { id, kind, title, guessed, photos: [], at };
    draft.photos.push(one);
    drafts.set(id, draft);
  };

  // Themes first: a gathered tag takes its photos out of the run of the year.
  const rest: Dated[] = [];
  const gather =
    order === 'chronological'
      ? []
      : (options.gather ??
        (order === 'themes' ? [...new Set(kept.flatMap((one) => one.photo.tags ?? []))] : []));
  kept.forEach((one, position) => {
    const tag = gather.find((candidate) => one.photo.tags?.includes(candidate));
    if (tag === undefined) rest.push(one);
    else {
      // In `themes` the sections follow the order of the tags; in `mixed`, the year.
      const at = order === 'themes' ? gather.indexOf(tag) - gather.length : position;
      into(`tag-${slug(tag)}`, 'tag', tag, false, one, at);
    }
  });

  // Busy days, with the busy days next to them, are sections of their own.
  const busy = options.busyDay ?? 6;
  const perDay = new Map<string, number>();
  for (const one of rest) {
    if (one.day) perDay.set(one.day, (perDay.get(one.day) ?? 0) + 1);
  }
  const busyDays = [...perDay].filter(([, count]) => count >= busy).map(([day]) => day);
  busyDays.sort();
  const runOf = new Map<string, { from: string; to: string }>();
  let run: { from: string; to: string } | undefined;
  for (const day of busyDays) {
    if (run && dayNumber(day) - dayNumber(run.to) <= 1) run.to = day;
    else run = { from: day, to: day };
    runOf.set(day, run);
  }

  const language = book.language;
  const monthName = formatter(language, { month: 'long', year: 'numeric' });
  const dayName = formatter(language, { day: 'numeric', month: 'long', year: 'numeric' });
  const named = (day: string) => dayName.format(new Date(wallClock(day)?.time ?? 0));

  rest.forEach((one, position) => {
    const at = kept.indexOf(one);
    if (!one.day || one.time === undefined) {
      into('undated', 'undated', '', true, one, kept.length + position);
      return;
    }
    const day = one.day;
    const event = options.events?.find(({ from, to }) => day >= from && day <= (to ?? from));
    if (event) {
      into(`event-${event.from}`, 'event', event.title, false, one, at);
      return;
    }
    const days = runOf.get(day);
    if (days) {
      const title =
        days.from === days.to
          ? named(days.from)
          : dayName.formatRange(
              new Date(wallClock(days.from)?.time ?? 0),
              new Date(wallClock(days.to)?.time ?? 0)
            );
      into(`days-${days.from}`, 'days', title, true, one, at);
      return;
    }
    const month = day.slice(0, 7);
    into(`month-${month}`, 'month', monthName.format(new Date(one.time)), true, one, at);
  });

  return [...drafts.values()].sort((a, b) => a.at - b.at);
}

/** How much a photo takes of a page, in stars. */
const load = (one: Dated) => (one.photo.whole ? Math.max(one.stars, 4) : one.stars);

/** A section's photos shared between pages that hold `room` stars each. */
function paginate(photos: readonly Dated[], room: number): Dated[][] {
  // Within a day, wide photos first and tall ones after: a page of one kind is cropped less.
  const ordered: Dated[] = [];
  let from = 0;
  while (from < photos.length) {
    let to = from + 1;
    while (to < photos.length && photos[to]?.day === photos[from]?.day) to += 1;
    const day = photos.slice(from, to);
    ordered.push(...day.filter((one) => one.aspect >= 1), ...day.filter((one) => one.aspect < 1));
    from = to;
  }

  const cap = countCap(room);
  const pages: Dated[][] = [];
  let page: Dated[] = [];
  let held = 0;
  const close = () => {
    if (page.length > 0) pages.push(page);
    page = [];
    held = 0;
  };
  for (const one of ordered) {
    if (one.stars >= OWN_PAGE) {
      close();
      pages.push([one]);
      continue;
    }
    if (page.length > 0 && (held + load(one) > room || page.length >= cap)) close();
    page.push(one);
    held += load(one);
  }
  close();

  // No photo alone at the end of a section: it joins the page before it.
  const last = pages[pages.length - 1];
  const before = pages[pages.length - 2];
  const alone = last?.length === 1 ? last[0] : undefined;
  if (
    alone &&
    before &&
    alone.stars < OWN_PAGE &&
    !alone.photo.whole &&
    before.length <= cap &&
    before.every((one) => one.stars < OWN_PAGE)
  ) {
    before.push(alone);
    pages.pop();
  }
  return pages;
}

/** The room a page has: the density's, or the one that comes nearest the pages asked for. */
function roomFor(drafts: readonly Draft[], options: PlanOptions): number {
  if (options.pages === undefined) return DENSITY[options.density ?? 'normal'];
  let best: number = DENSITY.normal;
  let off = Number.POSITIVE_INFINITY;
  for (let room = 3; room <= 30; room += 1) {
    const pages = drafts.reduce((sum, draft) => sum + paginate(draft.photos, room).length, 0);
    const distance = Math.abs(pages - options.pages);
    if (distance < off) {
      off = distance;
      best = room;
    }
  }
  return best;
}

function finish(draft: Draft, room: number): PlanSection {
  const pages = paginate(draft.photos, room).map(
    (page, index): PlanPage => ({
      photos: page.map((one) => one.photo),
      ...(index === 0 && draft.title !== '' ? { heading: draft.title } : {}),
    })
  );
  return { id: draft.id, kind: draft.kind, title: draft.title, guessed: draft.guessed, pages };
}

/** A page the layout could not seat as planned. */
export interface PlanProblem {
  section: string;
  /** The page's number within the plan, from 1. */
  page: number;
  /** `captions-dropped`: laid out without its captions. `not-placed`: left out of the operations. */
  code: 'captions-dropped' | 'not-placed';
}

export interface PlanOpsOptions {
  /** The fewest pixels per inch a photo should have, as for `suggestLayouts`. */
  minPpi?: number;
  /** The prefix of the spreads' ids. `plan` when not said. */
  prefix?: string;
}

/**
 * The operations that set a plan in a book: a spread for each two pages,
 * after the spreads the book has, each page laid out by the best suggestion
 * for its photos. A photo's stars are its weight on the page. The photos
 * must be assets of the book.
 */
export function planOps(
  book: Book,
  plan: BookPlan,
  options: PlanOpsOptions = {}
): { ops: BookOp[]; problems: PlanProblem[] } {
  const ops: BookOp[] = [];
  const problems: PlanProblem[] = [];
  const prefix = options.prefix ?? 'plan';
  let number = 0;
  for (const section of plan.sections) {
    for (const page of section.pages) {
      const side = number % 2 === 0 ? 'left' : 'right';
      const spread = `${prefix}-${String(Math.floor(number / 2) + 1).padStart(3, '0')}`;
      number += 1;
      if (side === 'left') ops.push({ op: 'addSpread', spread: { id: spread, kind: 'pages' } });
      const texts = page.heading ? [{ role: 'heading' as const, markdown: page.heading }] : [];
      // A heading stands at the top of its page wherever a good layout has it there,
      // so that the sections of a book open alike.
      const suggest = (captions: boolean) => {
        const found = suggestLayouts(book, {
          scope: 'page',
          side,
          photos: page.photos.map((photo) => ({
            asset: photo.asset,
            weight: Math.max(1, Math.round(photo.stars ?? DEFAULT_STARS)),
            ...(photo.focus ? { focus: photo.focus } : {}),
            ...(photo.whole ? { whole: true } : {}),
            ...(captions && photo.caption ? { caption: photo.caption } : {}),
          })),
          texts,
          count: texts.length > 0 ? 4 : 1,
          ...(options.minPpi !== undefined ? { minPpi: options.minPpi } : {}),
        });
        return found.find((one) => one.text === 'top') ?? found[0];
      };
      let chosen = suggest(true);
      if (!chosen && page.photos.some((photo) => photo.caption)) {
        chosen = suggest(false);
        if (chosen) problems.push({ section: section.id, page: number, code: 'captions-dropped' });
      }
      if (!chosen) {
        problems.push({ section: section.id, page: number, code: 'not-placed' });
        continue;
      }
      ops.push(...suggestionOps({ spread, side }, chosen));
    }
  }
  return { ops, problems };
}
