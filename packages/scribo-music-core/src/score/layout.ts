// Layout: a score, a view and a width in, positioned glyphs out. Pure, with no
// drawing in it: a renderer (this package's SVG in ./react, or react-native-svg) draws
// each glyph with its own paths at the place given. What is laid out:
//
// - systems (lines of music), broken where the next measure would not fit the
//   width, each but a short last one stretched to the width;
// - on each system its lines, a clef where the view has one, and on the first
//   the key signature and the time signature;
// - in each measure its events, spaced by their length (a half note gets more
//   room than a quarter, not twice as much), and a bar line after it (a final
//   one after the last);
// - a note's head (open for a whole or a half, filled for the rest), its
//   ledger lines, an accidental where the key doesn't give it, a stem, a flag
//   or a beam (eighths and sixteenths of one value within one beat are beamed),
//   a dot or two, and a tie to the next note;
// - a rest, by its value, with its dots.
//
// Every event also gets its place (system, x) and its time, so a page can put
// a playhead at a time (`playheadAt`) and a mark on a note.

import { add, compare, type Fraction, frac, sub, toNumber } from './fraction.js';
import {
  beatLength,
  type Clef,
  durationValue,
  type NoteBase,
  type Part,
  type Score,
  type TimedEvent,
  timeline,
} from './score.js';
import { VIEWS, type ViewKind, type ViewSpec, yOfPosition } from './views.js';

/** A note head's half width and half height; a whole note's head is wider. */
export const HEAD = { rx: 6.2, ry: 4.6 } as const;
export const WHOLE_HEAD = { rx: 7.6, ry: 5 } as const;
/** How far a stem reaches from its head. */
export const STEM_LENGTH = 35;
/** A beam's thickness, and how far a second beam is from the first. */
export const BEAM = { thickness: 4.5, gap: 7 } as const;
const LEDGER_REACH = 4.5;
/**
 * How far an accidental reaches over and under its line or space (a flat's
 * stem is the tallest), a tie's curve from its end, and a dot from its middle:
 * room the layout keeps for what is drawn round a point it gives.
 */
const ACCIDENTAL_REACH = { up: 14, down: 11 } as const;
const TIE_REACH = 6;
const DOT_REACH = 2;
/** Room kept clear past the furthest a note's glyphs reach, where they reach past the view's own bounds. */
const CLEARANCE = 4;

export type HeadShape = 'whole' | 'half' | 'filled';

export type Glyph =
  /** The view's lines across a system. */
  | { kind: 'lines'; system: number; x1: number; x2: number; ys: readonly number[] }
  | { kind: 'clef'; system: number; clef: Clef; x: number; y: number }
  /** A key signature's sharp or flat, or a note's accidental (0: a natural). */
  | { kind: 'accidental'; system: number; sign: number; x: number; y: number; event?: number }
  /** The time signature: its two numbers, centred on x, the top one's middle at y1 and the bottom one's at y2. */
  | {
      kind: 'time';
      system: number;
      beats: number;
      beatValue: number;
      x: number;
      y1: number;
      y2: number;
    }
  | {
      kind: 'barline';
      system: number;
      x: number;
      y1: number;
      y2: number;
      style: 'single' | 'final';
    }
  | {
      kind: 'head';
      system: number;
      event: number;
      shape: HeadShape;
      x: number;
      y: number;
      position: number;
    }
  | { kind: 'ledger'; system: number; event: number; x1: number; x2: number; y: number }
  | { kind: 'stem'; system: number; event: number; x: number; y1: number; y2: number }
  /** A flag at a stem's end: `count` of them (1 for an eighth, 2 for a sixteenth), up or down. */
  | {
      kind: 'flag';
      system: number;
      event: number;
      x: number;
      y: number;
      up: boolean;
      count: number;
    }
  /** A beam from the first stem to the last, at the stems' end: `count` beams. */
  | {
      kind: 'beam';
      system: number;
      events: readonly number[];
      x1: number;
      x2: number;
      y: number;
      up: boolean;
      count: number;
    }
  | { kind: 'dot'; system: number; event: number; x: number; y: number }
  /** A rest of a value (its anchor at y: ./views.ts `restY`). */
  | { kind: 'rest'; system: number; event: number; base: NoteBase; x: number; y: number }
  /** A tie from one head to the next, curved under (or over, `above`) them. */
  | {
      kind: 'tie';
      system: number;
      event: number;
      x1: number;
      x2: number;
      y: number;
      above: boolean;
    };

export interface LayoutEvent {
  index: number;
  measure: number;
  system: number;
  kind: 'note' | 'rest';
  /** The middle of its head, or of its rest. */
  x: number;
  y: number;
  start: Fraction;
  duration: Fraction;
}

export interface LayoutMeasure {
  index: number;
  system: number;
  x1: number;
  x2: number;
  start: Fraction;
}

export interface LayoutSystem {
  index: number;
  /** Its top line's y. */
  y: number;
  /** Its highest and lowest reach, for a playhead or a frame. */
  top: number;
  bottom: number;
  x1: number;
  x2: number;
  /** The first measure on it and the one after its last. */
  from: number;
  to: number;
}

export interface Layout {
  view: ViewKind;
  /** Laid out as a lane (`perWhole`): where time 0 is, and the units a whole note takes. A time's x is `origin + time × perWhole`. */
  lane?: { origin: number; perWhole: number };
  width: number;
  height: number;
  systems: LayoutSystem[];
  measures: LayoutMeasure[];
  events: LayoutEvent[];
  glyphs: Glyph[];
}

export interface LayoutOptions {
  view: ViewKind | ViewSpec;
  /** The width to fill, in staff units (a space is 10). */
  width: number;
  /** Which part; the first if not given. */
  part?: number;
  /** Room between two systems. */
  gap?: number;
  /** The notes alone: no time signature and no bar lines (a symbol shown by itself, as a lesson does). */
  bare?: boolean;
  /** At most this many bars on a line, however wide (a page that wants the same bars a line as it reads them). */
  maxBars?: number;
  /**
   * A lane, as a rhythm game scrolls one: every bar on one line, each event
   * placed by its time, `perWhole` units to a whole note, so a note's head is
   * where its time is and a line moved at a steady speed brings each to a
   * point on its beat. No clef or time signature; the width is the part's.
   * The rhythm view only: a staff view in a lane throws, as it would drop the
   * accidentals.
   */
  perWhole?: number;
  /** In a lane, room before time 0. */
  lead?: number;
}

/** In a lane, how far before a bar's first beat its bar line is drawn, clear of a note on the beat. */
export const LANE_BAR_LEAD = 11;

const MARGIN = 4;
const MEASURE_PAD = { left: 12, right: 6 };
const CLEF_WIDTH = 34;
const KEY_STEP = 9;
const TIME_WIDTH = 26;
const ACCIDENTAL_ROOM = 11;
/** A double flat is two flats side by side: the room of one more. */
const DOUBLE_FLAT_ROOM = 8;
/** The room a note's accidental takes before its head, by its sign. */
const accidentalRoom = (sign: number | null): number =>
  sign === null ? 0 : ACCIDENTAL_ROOM + (sign <= -2 ? DOUBLE_FLAT_ROOM : 0);
const DOT_ROOM = 5;
/** A system is stretched to the width only where that is no more than this much wider than it would be. */
const MAX_STRETCH = 1.6;

/** An event's room: more for a longer one, though not in proportion, so short notes stay readable. */
export function eventRoom(duration: Fraction): number {
  return 14 + 26 * Math.sqrt(toNumber(duration) * 4);
}

/** Where a key signature's sharps and flats sit, as treble staff positions in their order; the bass staff's are two lower. */
const KEY_POSITIONS = { sharp: [8, 5, 9, 6, 3, 7, 4], flat: [4, 7, 3, 6, 2, 5, 1] } as const;
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'] as const;
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'] as const;

/** What the key gives a letter: 1 sharp, −1 flat, 0. */
export function keyAlteration(fifths: number, letter: string): number {
  if (fifths > 0)
    return (SHARP_ORDER.slice(0, fifths) as readonly string[]).includes(letter) ? 1 : 0;
  if (fifths < 0)
    return (FLAT_ORDER.slice(0, -fifths) as readonly string[]).includes(letter) ? -1 : 0;
  return 0;
}

interface Planned {
  timed: TimedEvent;
  room: number;
  accidental: number | null;
}

/** A score laid out in a view, to a width. */
export function layoutScore(score: Score, options: LayoutOptions): Layout {
  const part = score.parts[options.part ?? 0];
  if (!part) throw new Error('no such part');
  return layoutPart(part, options);
}

/** What a part needs of a line, at its natural spacing: each event's room, each measure's width, and the header a line starts with. */
function planPart(part: Part, view: ViewSpec, bare: boolean) {
  const fifths = view.kind === 'staff' ? (part.key?.fifths ?? 0) : 0;
  const timed = timeline(part);
  const planned: Planned[] = timed.map((one) => {
    const event = one.event;
    const accidental =
      view.kind === 'staff' &&
      event.kind === 'note' &&
      event.pitch &&
      event.pitch.accidental !== keyAlteration(fifths, event.pitch.letter)
        ? event.pitch.accidental
        : null;
    return {
      timed: one,
      room: eventRoom(one.duration) + accidentalRoom(accidental) + event.duration.dots * DOT_ROOM,
      accidental,
    };
  });
  // Each measure's events, in order, put in their measures in one pass.
  const byMeasure: Planned[][] = part.measures.map(() => []);
  for (const one of planned) byMeasure[one.timed.measure]?.push(one);
  const natural = byMeasure.map(
    (events) => MEASURE_PAD.left + events.reduce((s, one) => s + one.room, 0) + MEASURE_PAD.right
  );
  const header = (first: boolean) =>
    (view.clef ? CLEF_WIDTH : 0) +
    (first && fifths !== 0 ? Math.abs(fifths) * KEY_STEP + 4 : 0) +
    (first && !bare ? TIME_WIDTH : 0);
  return { fifths, timed, byMeasure, natural, header };
}

/**
 * The width, in staff units, that a line of `bars` bars needs at its natural
 * spacing: the widest such line of the part, each with the first line's
 * header (clef, key and time signature). A page divides its box's pixels by
 * it for the scale at which that many bars fit a line, and lays out with
 * `maxBars` so they do.
 */
export function lineWidth(
  part: Part,
  {
    view: viewOption,
    bars,
    bare = false,
  }: { view: ViewKind | ViewSpec; bars: number; bare?: boolean }
): number {
  const view = typeof viewOption === 'string' ? VIEWS[viewOption] : viewOption;
  const { natural, header } = planPart(part, view, bare);
  const per = Math.max(1, Math.floor(bars));
  let widest = 0;
  for (let from = 0; from < natural.length; from += per)
    widest = Math.max(
      widest,
      natural.slice(from, from + per).reduce((a, b) => a + b, 0)
    );
  return Math.ceil(widest + header(true) + 2 * MARGIN);
}

export function layoutPart(
  part: Part,
  {
    view: viewOption,
    width: givenWidth,
    gap = 12,
    bare = false,
    maxBars,
    perWhole,
    lead = 0,
  }: LayoutOptions
): Layout {
  const view = typeof viewOption === 'string' ? VIEWS[viewOption] : viewOption;
  if (perWhole !== undefined) {
    // A lane has no key signature and no room for an accidental at a note's time: a rhythm's only.
    if (view.kind !== 'rhythm')
      throw new Error(`a lane is laid out in the rhythm view, not the ${view.kind} view`);
    return layoutLane(part, view, perWhole, lead);
  }
  const width = givenWidth;
  const clef = part.clef ?? 'treble';
  const { fifths, timed, byMeasure, natural, header } = planPart(part, view, bare);
  const cap = maxBars !== undefined ? Math.max(1, Math.floor(maxBars)) : Infinity;

  // Systems: as many measures as fit, at least one.
  const breaks: { from: number; to: number }[] = [];
  let from = 0;
  while (from < natural.length) {
    const room = width - 2 * MARGIN - header(breaks.length === 0);
    let to = from + 1;
    let used = natural[from]!;
    while (to < natural.length && to - from < cap && used + natural[to]! <= room)
      used += natural[to++]!;
    breaks.push({ from, to });
    from = to;
  }

  const pitch = view.bottom - view.top + gap;
  const glyphs: Glyph[] = [];
  const events: LayoutEvent[] = [];
  const measures: LayoutMeasure[] = [];
  const systems: LayoutSystem[] = [];

  breaks.forEach(({ from: first, to }, s) => {
    const y0 = s * pitch - view.top;
    const top = (y: number) => y0 + y;
    let x = MARGIN;
    const start = x;
    if (view.clef) {
      glyphs.push({ kind: 'clef', system: s, clef, x: x + 16, y: top(0) });
      x += CLEF_WIDTH;
    }
    if (s === 0 && fifths !== 0) {
      const positions = fifths > 0 ? KEY_POSITIONS.sharp : KEY_POSITIONS.flat;
      for (let i = 0; i < Math.abs(fifths); i++) {
        glyphs.push({
          kind: 'accidental',
          system: s,
          sign: Math.sign(fifths),
          x: x + 4 + i * KEY_STEP,
          y: top(yOfPosition(positions[i]! - (clef === 'bass' ? 2 : 0))),
        });
      }
      x += Math.abs(fifths) * KEY_STEP + 4;
    }
    if (s === 0 && !bare) {
      glyphs.push({
        kind: 'time',
        system: s,
        beats: part.time.beats,
        beatValue: part.time.beatValue,
        x: x + TIME_WIDTH / 2 - 2,
        y1: top(view.middle - 10),
        y2: top(view.middle + 10),
      });
      x += TIME_WIDTH;
    }
    const naturalWidth = natural.slice(first, to).reduce((a, b) => a + b, 0);
    const room = width - MARGIN - x;
    const last = to === natural.length;
    const stretch = Math.max(
      1,
      last && room / naturalWidth > MAX_STRETCH ? 1 : room / naturalWidth
    );
    for (let m = first; m < to; m++) {
      const mx1 = x;
      const mWidth = natural[m]! * stretch;
      let ex = mx1 + MEASURE_PAD.left * stretch;
      for (const one of byMeasure[m]!) {
        const room = one.room * stretch;
        const headX = ex + accidentalRoom(one.accidental) + 8;
        placeEvent(one, headX, s, top);
        ex += room;
      }
      x = mx1 + mWidth;
      measures.push({
        index: m,
        system: s,
        x1: mx1,
        x2: x,
        start: byMeasure[m]![0]?.timed.start ?? frac(0),
      });
      if (!bare)
        glyphs.push({
          kind: 'barline',
          system: s,
          x,
          y1: top(view.barTop),
          y2: top(view.barBottom),
          style: m === natural.length - 1 ? 'final' : 'single',
        });
    }
    glyphs.unshift({ kind: 'lines', system: s, x1: start, x2: x, ys: view.lines.map(top) });
    systems.push({
      index: s,
      y: top(0),
      top: top(view.top),
      bottom: top(view.bottom),
      x1: start,
      x2: x,
      from: first,
      to,
    });
  });

  function placeEvent(one: Planned, x: number, system: number, top: (y: number) => number) {
    const { timed: t } = one;
    const event = t.event;
    if (event.kind === 'rest') {
      const y = top(view.restY(event.duration.base));
      glyphs.push({ kind: 'rest', system, event: t.index, base: event.duration.base, x, y });
      for (let d = 0; d < event.duration.dots; d++)
        glyphs.push({
          kind: 'dot',
          system,
          event: t.index,
          x: x + 9 + d * DOT_ROOM,
          y: top(view.middle - 5),
        });
      events.push({
        index: t.index,
        measure: t.measure,
        system,
        kind: 'rest',
        x,
        y,
        start: t.start,
        duration: t.duration,
      });
      return;
    }
    const place = view.placeNote(event.pitch, clef);
    const y = top(place.y);
    const shape: HeadShape =
      event.duration.base === 1 ? 'whole' : event.duration.base === 2 ? 'half' : 'filled';
    const head = shape === 'whole' ? WHOLE_HEAD : HEAD;
    for (const ledger of place.ledgers)
      glyphs.push({
        kind: 'ledger',
        system,
        event: t.index,
        x1: x - head.rx - LEDGER_REACH,
        x2: x + head.rx + LEDGER_REACH,
        y: top(ledger),
      });
    if (one.accidental !== null)
      glyphs.push({
        kind: 'accidental',
        system,
        sign: one.accidental,
        x: x - head.rx - 7,
        y,
        event: t.index,
      });
    glyphs.push({ kind: 'head', system, event: t.index, shape, x, y, position: place.position });
    // A dot sits in a space: a note on a line has its dot in the space over it.
    const dotY = place.position % 2 === 0 ? y - 5 : y;
    for (let d = 0; d < event.duration.dots; d++)
      glyphs.push({
        kind: 'dot',
        system,
        event: t.index,
        x: x + head.rx + 4 + d * DOT_ROOM,
        y: dotY,
      });
    events.push({
      index: t.index,
      measure: t.measure,
      system,
      kind: 'note',
      x,
      y,
      start: t.start,
      duration: t.duration,
    });
  }

  stemsAndBeams(part, view, clef, timed, events, glyphs);

  const height = fitSystems(view, gap, systems, events, glyphs);
  // A measure is never squeezed below its natural width, so one that does not
  // fit the width asked for reaches past it; the width given back holds it.
  // A line stretched to the width can end a rounding error past it, which is
  // no reason to widen it.
  const widest = Math.max(...systems.map((system) => system.x2 + MARGIN));
  const reach = widest > width + 1e-6 ? widest : width;
  return { view: view.kind, width: reach, height, systems, measures, events, glyphs };
}

/** A part's stems, flags, beams (by beat) and ties, onto glyphs, from its events placed. */
function stemsAndBeams(
  part: Part,
  view: ViewSpec,
  clef: Clef,
  timed: readonly TimedEvent[],
  events: readonly LayoutEvent[],
  glyphs: Glyph[]
) {
  const beat = beatLength(part.time);
  // Stems, flags and beams: the notes shorter than a whole, grouped by beat for beams.
  const layoutOf = new Map(events.map((one) => [one.index, one]));
  const stemmed = timed.filter((t) => t.event.kind === 'note' && t.event.duration.base > 1);
  const groups = beamGroups(timed, beat);
  const inGroup = new Set(groups.flat());
  const positionOf = (index: number) => {
    const t = timed[index]!;
    return t.event.kind === 'note' ? view.placeNote(t.event.pitch, clef).position : 4;
  };
  for (const t of stemmed) {
    if (inGroup.has(t.index)) continue;
    const at = layoutOf.get(t.index)!;
    const up = view.stemUp(positionOf(t.index));
    const stem = stemOf(at, up, at.system);
    glyphs.push(stem);
    const count = flagCount(t.event.duration.base);
    if (count > 0)
      glyphs.push({
        kind: 'flag',
        system: at.system,
        event: t.index,
        x: stem.x,
        y: stem.y2,
        up,
        count,
      });
  }
  for (const group of groups) {
    const ats = group.map((index) => layoutOf.get(index)!);
    const system = ats[0]!.system;
    if (ats.some((at) => at.system !== system)) continue;
    const mean = group.reduce((s, index) => s + positionOf(index), 0) / group.length;
    const up = view.stemUp(mean);
    const y = up
      ? Math.min(...ats.map((at) => at.y)) - STEM_LENGTH
      : Math.max(...ats.map((at) => at.y)) + STEM_LENGTH;
    const stems = ats.map((at) => ({ ...stemOf(at, up, system), y2: y }));
    glyphs.push(...stems);
    glyphs.push({
      kind: 'beam',
      system,
      events: group,
      x1: stems[0]!.x,
      x2: stems.at(-1)!.x,
      y,
      up,
      count: flagCount(timed[group[0]!]!.event.duration.base),
    });
  }
  // Ties, on one system.
  for (const t of timed) {
    if (t.event.kind !== 'note' || !t.event.tie) continue;
    const a = layoutOf.get(t.index);
    const b = layoutOf.get(t.index + 1);
    if (!a || !b || a.system !== b.system) continue;
    const above = !view.stemUp(positionOf(t.index));
    glyphs.push({
      kind: 'tie',
      system: a.system,
      event: t.index,
      x1: a.x + 3,
      x2: b.x - 3,
      y: a.y + (above ? -7 : 7),
      above,
    });
  }
}

/** A part as a lane: one line, each event at its time (see `perWhole`). Stems, flags, beams and ties as on a page. */
function layoutLane(part: Part, view: ViewSpec, perWhole: number, lead: number): Layout {
  const clef = part.clef ?? 'treble';
  const timed = timeline(part);
  const origin = MARGIN + lead;
  const xAt = (time: Fraction) => origin + toNumber(time) * perWhole;
  const top = (y: number) => y - view.top;
  const glyphs: Glyph[] = [];
  const events: LayoutEvent[] = [];
  const measures: LayoutMeasure[] = [];
  let start = frac(0);
  part.measures.forEach((measure, m) => {
    const end = add(
      start,
      measure.events.reduce((sum, event) => add(sum, durationValue(event.duration)), frac(0))
    );
    measures.push({ index: m, system: 0, x1: xAt(start), x2: xAt(end), start });
    glyphs.push({
      kind: 'barline',
      system: 0,
      x: xAt(end) - LANE_BAR_LEAD,
      y1: top(view.barTop),
      y2: top(view.barBottom),
      style: m === part.measures.length - 1 ? 'final' : 'single',
    });
    start = end;
  });
  for (const t of timed) {
    const event = t.event;
    const x = xAt(t.start);
    if (event.kind === 'rest') {
      const y = top(view.restY(event.duration.base));
      glyphs.push({ kind: 'rest', system: 0, event: t.index, base: event.duration.base, x, y });
      for (let d = 0; d < event.duration.dots; d++)
        glyphs.push({
          kind: 'dot',
          system: 0,
          event: t.index,
          x: x + 9 + d * DOT_ROOM,
          y: top(view.middle - 5),
        });
      events.push({
        index: t.index,
        measure: t.measure,
        system: 0,
        kind: 'rest',
        x,
        y,
        start: t.start,
        duration: t.duration,
      });
      continue;
    }
    const place = view.placeNote(event.pitch, clef);
    const y = top(place.y);
    const shape: HeadShape =
      event.duration.base === 1 ? 'whole' : event.duration.base === 2 ? 'half' : 'filled';
    const head = shape === 'whole' ? WHOLE_HEAD : HEAD;
    for (const ledger of place.ledgers)
      glyphs.push({
        kind: 'ledger',
        system: 0,
        event: t.index,
        x1: x - head.rx - LEDGER_REACH,
        x2: x + head.rx + LEDGER_REACH,
        y: top(ledger),
      });
    glyphs.push({ kind: 'head', system: 0, event: t.index, shape, x, y, position: place.position });
    const dotY = place.position % 2 === 0 ? y - 5 : y;
    for (let d = 0; d < event.duration.dots; d++)
      glyphs.push({
        kind: 'dot',
        system: 0,
        event: t.index,
        x: x + head.rx + 4 + d * DOT_ROOM,
        y: dotY,
      });
    events.push({
      index: t.index,
      measure: t.measure,
      system: 0,
      kind: 'note',
      x,
      y,
      start: t.start,
      duration: t.duration,
    });
  }
  stemsAndBeams(part, view, clef, timed, events, glyphs);
  const width = xAt(start) + MARGIN;
  glyphs.unshift({
    kind: 'lines',
    system: 0,
    x1: MARGIN,
    x2: width - MARGIN,
    ys: view.lines.map(top),
  });
  const systems: LayoutSystem[] = [
    {
      index: 0,
      y: top(0),
      top: top(view.top),
      bottom: top(view.bottom),
      x1: MARGIN,
      x2: width - MARGIN,
      from: 0,
      to: part.measures.length,
    },
  ];
  const height = fitSystems(view, 0, systems, events, glyphs);
  return {
    view: view.kind,
    width,
    height,
    systems,
    measures,
    events,
    glyphs,
    lane: { origin, perWhole },
  };
}

/** How far a glyph reaches up and down, where it can reach past the view's bounds: a note's glyphs. */
function reachOf(glyph: Glyph): readonly [number, number] | null {
  switch (glyph.kind) {
    case 'head': {
      const ry = glyph.shape === 'whole' ? WHOLE_HEAD.ry : HEAD.rx;
      return [glyph.y - ry, glyph.y + ry];
    }
    case 'ledger':
      return [glyph.y, glyph.y];
    case 'accidental':
      return [glyph.y - ACCIDENTAL_REACH.up, glyph.y + ACCIDENTAL_REACH.down];
    case 'stem':
      return [Math.min(glyph.y1, glyph.y2), Math.max(glyph.y1, glyph.y2)];
    case 'beam': {
      const depth = (glyph.count - 1) * BEAM.gap + BEAM.thickness;
      return glyph.up ? [glyph.y, glyph.y + depth] : [glyph.y - depth, glyph.y];
    }
    case 'flag':
      return [glyph.y, glyph.y];
    case 'dot':
      return [glyph.y - DOT_REACH, glyph.y + DOT_REACH];
    case 'tie':
      return glyph.above ? [glyph.y - TIE_REACH, glyph.y] : [glyph.y, glyph.y + TIE_REACH];
    default:
      // Lines, clefs, time signatures and rests are where the view puts them, inside its bounds.
      return null;
  }
}

/**
 * Makes each system tall enough for its glyphs, and stacks the systems with
 * `gap` between them; gives back the layout's height. A system reaches from
 * the view's `top` to its `bottom`, or further where a note's glyphs reach
 * past them (a note on ledger lines far over or under a staff, its stem, its
 * accidental), with `CLEARANCE` to spare. The systems come in laid out at the
 * view's bounds; where one grows, it and every system after it are moved
 * down. Where none grows, nothing is changed.
 */
function fitSystems(
  view: ViewSpec,
  gap: number,
  systems: LayoutSystem[],
  events: LayoutEvent[],
  glyphs: Glyph[]
): number {
  const low = systems.map(() => Infinity);
  const high = systems.map(() => -Infinity);
  for (const glyph of glyphs) {
    const reach = reachOf(glyph);
    if (!reach) continue;
    low[glyph.system] = Math.min(low[glyph.system]!, reach[0]);
    high[glyph.system] = Math.max(high[glyph.system]!, reach[1]);
  }
  const shifts: number[] = [];
  let next = 0;
  systems.forEach((system, s) => {
    // In the system's own units: its top line at 0.
    const offset = system.y;
    const top = Math.min(view.top, low[s]! - offset - CLEARANCE);
    const bottom = Math.max(view.bottom, high[s]! - offset + CLEARANCE);
    const y = next - top;
    shifts.push(y - offset);
    system.y = y;
    system.top = y + top;
    system.bottom = y + bottom;
    next = system.bottom + gap;
  });
  if (shifts.some((shift) => shift !== 0)) {
    for (const event of events) event.y += shifts[event.system]!;
    glyphs.forEach((glyph, index) => {
      glyphs[index] = moved(glyph, shifts[glyph.system]!);
    });
  }
  return next - gap;
}

/** A glyph moved down by `by`. */
function moved(glyph: Glyph, by: number): Glyph {
  if (by === 0) return glyph;
  const copy = { ...glyph } as Record<string, unknown>;
  for (const key of ['y', 'y1', 'y2'])
    if (typeof copy[key] === 'number') copy[key] = (copy[key] as number) + by;
  if (Array.isArray(copy.ys)) copy.ys = (copy.ys as number[]).map((y) => y + by);
  return copy as Glyph;
}

/** Where a lane puts a time (whole notes from the start). */
export const laneX = (layout: Pick<Layout, 'lane'>, time: number): number =>
  layout.lane ? layout.lane.origin + time * layout.lane.perWhole : 0;

const flagCount = (base: NoteBase): number => (base === 8 ? 1 : base === 16 ? 2 : 0);

function stemOf(at: LayoutEvent, up: boolean, system: number): Extract<Glyph, { kind: 'stem' }> {
  return up
    ? {
        kind: 'stem',
        system,
        event: at.index,
        x: at.x + HEAD.rx - 0.7,
        y1: at.y - 1,
        y2: at.y - STEM_LENGTH,
      }
    : {
        kind: 'stem',
        system,
        event: at.index,
        x: at.x - HEAD.rx + 0.7,
        y1: at.y + 1,
        y2: at.y + STEM_LENGTH,
      };
}

/**
 * The notes beamed together: two or more eighths (or sixteenths) of one value
 * in a row, within one beat of one measure, with no rest between. Each group
 * is the events' indices.
 */
export function beamGroups(timed: readonly TimedEvent[], beat: Fraction): number[][] {
  const groups: number[][] = [];
  let current: number[] = [];
  let key = '';
  const close = () => {
    if (current.length >= 2) groups.push(current);
    current = [];
    key = '';
  };
  let measureStart = frac(0);
  let measure = -1;
  for (const t of timed) {
    if (t.measure !== measure) {
      close();
      measure = t.measure;
      measureStart = t.start;
    }
    const event = t.event;
    if (event.kind !== 'note' || event.duration.base < 8 || event.duration.dots > 0) {
      close();
      continue;
    }
    const inBar = sub(t.start, measureStart);
    const beatIndex = Math.floor(toNumber(inBar) / toNumber(beat) + 1e-9);
    const endBeat = Math.floor(
      toNumber(sub(add(inBar, t.duration), frac(1, 1024))) / toNumber(beat) + 1e-9
    );
    const thisKey = `${beatIndex}:${event.duration.base}`;
    if (beatIndex !== endBeat) {
      close();
      continue;
    }
    if (thisKey !== key) close();
    key = thisKey;
    current.push(t.index);
  }
  close();
  return groups;
}

/** Where a playhead is at a time (whole notes from the start): its system and x, gliding through each event. Before the start: at the first event; after the end: at the last bar line. */
export function playheadAt(
  layout: Layout,
  at: Fraction | number
): { system: number; x: number; event: number | null } {
  const time = typeof at === 'number' ? at : toNumber(at);
  const events = layout.events;
  if (events.length === 0) return { system: 0, x: 0, event: null };
  if (time <= toNumber(events[0]!.start))
    return { system: events[0]!.system, x: events[0]!.x, event: 0 };
  for (let i = 0; i < events.length; i++) {
    const one = events[i]!;
    const start = toNumber(one.start);
    const end = start + toNumber(one.duration);
    if (time >= end) continue;
    const next = events[i + 1];
    const measure = layout.measures[one.measure]!;
    const toX =
      next && next.system === one.system && next.measure === one.measure ? next.x : measure.x2 - 4;
    return {
      system: one.system,
      x: one.x + ((time - start) / (end - start)) * (toX - one.x),
      event: one.index,
    };
  }
  const last = layout.measures.at(-1)!;
  return { system: last.system, x: last.x2, event: null };
}

/** The event sounding at a time, or null outside the music. */
export function eventAt(layout: Layout, at: Fraction): number | null {
  const found = layout.events.find(
    (one) => compare(one.start, at) <= 0 && compare(at, add(one.start, one.duration)) < 0
  );
  return found ? found.index : null;
}
