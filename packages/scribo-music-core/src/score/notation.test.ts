import { describe, expect, it } from 'vitest';

import { add, compare, equals, format, frac, mul, sub, sum, toNumber } from './fraction.js';
import {
  beamGroups,
  eventAt,
  eventRoom,
  type Glyph,
  keyAlteration,
  type Layout,
  laneX,
  layoutPart,
  layoutScore,
  lineWidth,
  playheadAt,
} from './layout.js';
import { diatonicStep, midiOf, parsePitch, pitchKey } from './pitch.js';
import {
  barLength,
  durationValue,
  onBeat,
  type Part,
  partLength,
  timeline,
  validateScore,
} from './score.js';
import { formatPart, NotationTextError, parseEvent, parsePart } from './text.js';
import {
  ledgerPositions,
  RHYTHM_VIEW,
  STAFF_VIEW,
  staffPosition,
  type ViewSpec,
  yOfPosition,
} from './views.js';

const of = <K extends Glyph['kind']>(layout: Layout, kind: K) =>
  layout.glyphs.filter((g): g is Extract<Glyph, { kind: K }> => g.kind === kind);

describe('fractions', () => {
  it('are kept reduced, with exact sums', () => {
    expect(frac(2, 4)).toEqual({ n: 1, d: 2 });
    expect(frac(3, -6)).toEqual({ n: -1, d: 2 });
    expect(add(frac(1, 4), frac(1, 8))).toEqual(frac(3, 8));
    expect(sub(frac(1, 2), frac(3, 4))).toEqual(frac(-1, 4));
    expect(mul(frac(2, 3), frac(3, 4))).toEqual(frac(1, 2));
    expect(sum([frac(1, 4), frac(1, 4), frac(1, 2)])).toEqual(frac(1));
    expect(compare(frac(1, 3), frac(1, 4))).toBeGreaterThan(0);
    expect(equals(frac(6, 8), frac(3, 4))).toBe(true);
    expect(toNumber(frac(3, 8))).toBe(0.375);
    expect(format(frac(3, 4))).toBe('3/4');
    expect(format(frac(2))).toBe('2');
    expect(() => frac(1, 0)).toThrow();
    expect(() => frac(0.5, 2)).toThrow();
  });
});

describe('pitches', () => {
  it("read and write a key, and find a piano's key and a staff's step", () => {
    expect(parsePitch('C4')).toEqual({ letter: 'C', accidental: 0, octave: 4 });
    expect(parsePitch('F#4')).toEqual({ letter: 'F', accidental: 1, octave: 4 });
    expect(parsePitch('Bb3')).toEqual({ letter: 'B', accidental: -1, octave: 3 });
    expect(parsePitch('H4')).toBeNull();
    expect(pitchKey(parsePitch('Ebb3')!)).toBe('Ebb3');
    expect(midiOf(parsePitch('C4')!)).toBe(60);
    expect(midiOf(parsePitch('A4')!)).toBe(69);
    expect(midiOf(parsePitch('Bb3')!)).toBe(58);
    expect(diatonicStep(parsePitch('D4')!) - diatonicStep(parsePitch('C4')!)).toBe(1);
  });
});

describe('durations and bars', () => {
  it('are exact fractions of a whole note, dots adding half and a quarter', () => {
    expect(durationValue({ base: 1, dots: 0 })).toEqual(frac(1));
    expect(durationValue({ base: 4, dots: 0 })).toEqual(frac(1, 4));
    expect(durationValue({ base: 4, dots: 1 })).toEqual(frac(3, 8));
    expect(durationValue({ base: 2, dots: 1 })).toEqual(frac(3, 4));
    expect(durationValue({ base: 2, dots: 2 })).toEqual(frac(7, 8));
    expect(durationValue({ base: 16, dots: 0 })).toEqual(frac(1, 16));
  });

  it('add up to the time signature in 4/4 and 3/4, or are said to be wrong', () => {
    expect(barLength({ beats: 4, beatValue: 4 })).toEqual(frac(1));
    expect(barLength({ beats: 3, beatValue: 4 })).toEqual(frac(3, 4));
    const waltz = parsePart('3/4 | h. | q q q | h q');
    expect(validateScore({ parts: [waltz] })).toEqual([]);
    const wrong: Part = { ...waltz, measures: [...waltz.measures, { events: [parseEvent('h')!] }] };
    expect(validateScore({ parts: [wrong] })).toEqual([
      { part: '1', measure: 4, message: 'has 1/2, not 3/4' },
    ]);
    const tieToRest: Part = {
      id: 't',
      time: { beats: 4, beatValue: 4 },
      measures: [{ events: [parseEvent('h~')!, parseEvent('rh')!] }],
    };
    expect(validateScore({ parts: [tieToRest] })[0]?.message).toBe('a tie to no note');
  });

  it('tie a note only to the same pitch, spelled the same, or a rhythm note to a rhythm note', () => {
    for (const text of [
      '4/4 | h~ h',
      '4/4 | C4:h~ C4:h',
      '4/4 | w~ | w',
      '4/4 | F#4:w~ | F#4:h rh',
    ])
      expect(() => parsePart(text), text).not.toThrow();
    for (const text of [
      '4/4 | C4:h~ D4:h',
      '4/4 | C4:h~ C5:h',
      '4/4 | C#4:h~ Db4:h',
      '4/4 | C4:h~ h',
      '4/4 | h~ C4:h',
    ])
      expect(() => parsePart(text), text).toThrow('bar 1: a tie to a note of another pitch');
    expect(() => parsePart('4/4 | w | G4:w~ | A4:w')).toThrow(
      'bar 2: a tie to a note of another pitch'
    );
  });

  it("time every event from the part's start", () => {
    const part = parsePart('q. e h | w');
    const timed = timeline(part);
    expect(timed.map((t) => format(t.start))).toEqual(['0', '3/8', '1/2', '1']);
    expect(timed.map((t) => t.measure)).toEqual([0, 0, 0, 1]);
    expect(partLength(part)).toEqual(frac(2));
    expect(onBeat(part.time, frac(1, 4))).toBe(true);
    expect(onBeat(part.time, frac(3, 8))).toBe(false);
  });
});

describe('the text format', () => {
  it('reads events: values, dots, rests, pitches and ties', () => {
    expect(parseEvent('q')).toEqual({ kind: 'note', duration: { base: 4, dots: 0 } });
    expect(parseEvent('h.')).toEqual({ kind: 'note', duration: { base: 2, dots: 1 } });
    expect(parseEvent('rq')).toEqual({ kind: 'rest', duration: { base: 4, dots: 0 } });
    expect(parseEvent('G4:e~')).toEqual({
      kind: 'note',
      duration: { base: 8, dots: 0 },
      pitch: { letter: 'G', accidental: 0, octave: 4 },
      tie: true,
    });
    expect(parseEvent('F#4:q..')?.duration).toEqual({ base: 4, dots: 2 });
    for (const bad of ['x', 'C4q', 'C4:rq', 'rq~', 'q...', 'H4:q', ''])
      expect(parseEvent(bad), bad).toBeNull();
  });

  it("reads a heading (time, key, clef) and bars, and throws for a bar that doesn't add up", () => {
    const part = parsePart('3/4 K:-1 bass | F3:h. | Bb2:q C3:q D3:q', { id: 'b' });
    expect(part.time).toEqual({ beats: 3, beatValue: 4 });
    expect(part.key).toEqual({ fifths: -1 });
    expect(part.clef).toBe('bass');
    expect(part.measures).toHaveLength(2);
    expect(() => parsePart('q q q | q q q q')).toThrow(NotationTextError);
    expect(() => parsePart('q q q')).toThrow('bar 1: adds up to 3/4, not 1/1');
    expect(() => parsePart('q q zz q')).toThrow('not an event: «zz»');
    expect(() => parsePart('4/4 |')).toThrow('no bars');
  });

  it('takes a bar line at either end, but says where a bar between two is empty', () => {
    expect(parsePart('| w |').measures).toHaveLength(1);
    expect(parsePart('4/4 | w | w |').measures).toHaveLength(2);
    expect(() => parsePart('4/4 | w | | w')).toThrow('bar 2: empty');
    expect(() => parsePart('4/4 w || w')).toThrow('bar 2: empty');
    // A later bar keeps its number: the empty one is counted.
    expect(() => parsePart('4/4 | w | | w | q')).toThrow('bar 2: empty');
    expect(() => parsePart('4/4 | w | w | w | q')).toThrow('bar 4: adds up to 1/4, not 1/1');
  });

  it('writes a part back as text that reads to the same part', () => {
    for (const text of [
      '4/4 | C4:q D4:q E4:h | rw',
      '3/4 K:2 | D4:q. E4:e F#4:q | A4:h~ A4:q',
      '4/4 bass | e e re e q q | s s s s rq h',
    ]) {
      const part = parsePart(text);
      expect(parsePart(formatPart(part))).toEqual(part);
    }
  });
});

describe('the views', () => {
  it("place a pitch on its clef's staff, with ledger lines", () => {
    expect(staffPosition('treble', parsePitch('E4')!)).toBe(0);
    expect(staffPosition('treble', parsePitch('C4')!)).toBe(-2);
    expect(staffPosition('bass', parsePitch('C4')!)).toBe(10);
    expect(yOfPosition(0)).toBe(40);
    expect(yOfPosition(8)).toBe(0);
    expect(ledgerPositions(-2)).toEqual([-2]);
    expect(ledgerPositions(-5)).toEqual([-2, -4]);
    expect(ledgerPositions(12)).toEqual([10, 12]);
    expect(STAFF_VIEW.placeNote(parsePitch('C4')!, 'treble')).toEqual({
      y: 50,
      position: -2,
      ledgers: [50],
    });
    expect(STAFF_VIEW.stemUp(3)).toBe(true);
    expect(STAFF_VIEW.stemUp(4)).toBe(false);
  });

  it('put every note of a rhythm on its one line, stems up', () => {
    expect(RHYTHM_VIEW.placeNote(parsePitch('C6')!, 'treble').y).toBe(20);
    expect(RHYTHM_VIEW.lines).toEqual([20]);
    expect(RHYTHM_VIEW.stemUp(0)).toBe(true);
  });
});

describe('the layout', () => {
  it('lays a line of rhythm out on one line: time signature, heads by kind, stems, a dot, rests and bar lines', () => {
    const layout = layoutPart(parsePart('q h. | rh rq q | w'), { view: 'rhythm', width: 600 });
    expect(layout.systems).toHaveLength(1);
    expect(of(layout, 'lines')[0]!.ys).toHaveLength(1);
    expect(of(layout, 'clef')).toHaveLength(0);
    expect(of(layout, 'time')).toEqual([expect.objectContaining({ beats: 4, beatValue: 4 })]);
    expect(of(layout, 'head').map((g) => g.shape)).toEqual(['filled', 'half', 'filled', 'whole']);
    // A whole note has no stem; the others' go up.
    expect(of(layout, 'stem')).toHaveLength(3);
    for (const stem of of(layout, 'stem')) expect(stem.y2).toBeLessThan(stem.y1);
    expect(of(layout, 'dot')).toHaveLength(1);
    expect(of(layout, 'rest').map((g) => g.base)).toEqual([2, 4]);
    expect(of(layout, 'barline').map((g) => g.style)).toEqual(['single', 'single', 'final']);
    // Every head on the line.
    const line = of(layout, 'lines')[0]!.ys[0]!;
    for (const head of of(layout, 'head')) expect(head.y).toBe(line);
  });

  it('spaces events by their length, left to right, inside their measures', () => {
    expect(eventRoom(frac(1, 2))).toBeGreaterThan(eventRoom(frac(1, 4)));
    expect(eventRoom(frac(1, 2))).toBeLessThan(2 * eventRoom(frac(1, 4)));
    const layout = layoutPart(parsePart('q q h | e e e e q q'), { view: 'rhythm', width: 800 });
    const xs = layout.events.map((e) => e.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (const event of layout.events) {
      const measure = layout.measures[event.measure]!;
      expect(event.x).toBeGreaterThan(measure.x1);
      expect(event.x).toBeLessThan(measure.x2);
    }
  });

  it('beams eighths within a beat, and flags one alone', () => {
    const part = parsePart('e e e e q e re | e e h.');
    expect(beamGroups(timeline(part), frac(1, 4))).toEqual([
      [0, 1],
      [2, 3],
      [7, 8],
    ]);
    const layout = layoutPart(part, { view: 'rhythm', width: 800 });
    const beams = of(layout, 'beam');
    expect(beams.map((b) => b.events)).toEqual([
      [0, 1],
      [2, 3],
      [7, 8],
    ]);
    // The stems of a beamed pair end at the beam.
    for (const beam of beams) {
      const stems = of(layout, 'stem').filter((s) => beam.events.includes(s.event));
      expect(stems.map((s) => s.y2)).toEqual([beam.y, beam.y]);
      expect(stems[0]!.x).toBe(beam.x1);
      expect(stems[1]!.x).toBe(beam.x2);
    }
    expect(of(layout, 'flag')).toEqual([expect.objectContaining({ event: 5, count: 1, up: true })]);
    expect(of(layout, 'rest').map((r) => r.base)).toEqual([8]);
  });

  it("doesn't beam across a beat, or a dotted note", () => {
    // The second and third eighths are in two beats.
    expect(beamGroups(timeline(parsePart('e q e e e q')), frac(1, 4))).toEqual([[3, 4]]);
    expect(beamGroups(timeline(parsePart('q. e h')), frac(1, 4))).toEqual([]);
    expect(beamGroups(timeline(parsePart('e q e h')), frac(1, 4))).toEqual([]);
  });

  it('draws a melody on the staff with its clef, ledger lines and stems by where the notes sit', () => {
    const layout = layoutPart(parsePart('C4:q E4:q B4:q C5:q | A5:w', { clef: 'treble' }), {
      view: 'staff',
      width: 600,
    });
    expect(of(layout, 'clef')).toEqual([expect.objectContaining({ clef: 'treble' })]);
    expect(of(layout, 'lines')[0]!.ys).toHaveLength(5);
    const heads = of(layout, 'head');
    expect(heads.map((h) => h.position)).toEqual([-2, 0, 4, 5, 10]);
    expect(of(layout, 'ledger').map((l) => l.event)).toEqual([0, 4]);
    const stems = of(layout, 'stem');
    // Under the middle line up, from it down.
    expect(stems.map((s) => s.y2 < s.y1)).toEqual([true, true, false, false]);
  });

  it("writes a key signature, and an accidental only where the key doesn't give it", () => {
    expect(keyAlteration(1, 'F')).toBe(1);
    expect(keyAlteration(1, 'C')).toBe(0);
    expect(keyAlteration(-2, 'E')).toBe(-1);
    const layout = layoutPart(parsePart('K:1 | G4:q F#4:q F4:q C#5:q'), {
      view: 'staff',
      width: 600,
    });
    const accidentals = of(layout, 'accidental');
    // The key's sharp, a natural on the F, and a sharp on the C.
    expect(accidentals.filter((a) => a.event === undefined).map((a) => a.sign)).toEqual([1]);
    expect(accidentals.filter((a) => a.event !== undefined).map((a) => [a.event, a.sign])).toEqual([
      [2, 0],
      [3, 1],
    ]);
  });

  it('ties a note to the next on its system', () => {
    const layout = layoutPart(parsePart('C4:h~ C4:q D4:q'), { view: 'staff', width: 600 });
    expect(of(layout, 'tie')).toEqual([expect.objectContaining({ event: 0 })]);
  });

  it('breaks into systems to fit the width, each starting with its clef and the first with the time signature', () => {
    const part = parsePart(
      'C4:q D4:q E4:q F4:q | G4:h G4:h | A4:q A4:q A4:q A4:q | G4:w | F4:q F4:q F4:q F4:q | E4:h E4:h',
      { clef: 'treble' }
    );
    const narrow = layoutPart(part, { view: 'staff', width: 320 });
    const wide = layoutPart(part, { view: 'staff', width: 1400 });
    expect(wide.systems).toHaveLength(1);
    expect(narrow.systems.length).toBeGreaterThan(1);
    expect(of(narrow, 'clef')).toHaveLength(narrow.systems.length);
    expect(of(narrow, 'time')).toHaveLength(1);
    // Systems stacked, none wider than the width, the measures in order across them.
    for (const system of narrow.systems) expect(system.x2).toBeLessThanOrEqual(320 + 0.001);
    for (let i = 1; i < narrow.systems.length; i++) {
      expect(narrow.systems[i]!.y).toBeGreaterThan(narrow.systems[i - 1]!.bottom);
      expect(narrow.systems[i]!.from).toBe(narrow.systems[i - 1]!.to);
    }
    expect(narrow.height).toBeGreaterThan(wide.height);
    // A full system is stretched to the width.
    expect(narrow.systems[0]!.x2).toBeCloseTo(320 - 4, 0);
  });

  it('puts as many bars on a line as the width holds, up to a cap, and says the width a number of bars needs', () => {
    const bars =
      'C4:q D4:q E4:q C4:q | E4:q F4:q G4:h | G4:e A4:e G4:e F4:e E4:q C4:q | D4:q G3:q C4:h';
    const tune = parsePart(bars, { clef: 'treble' });
    const barsPerLine = (layout: Layout) => layout.systems.map((s) => s.to - s.from);
    const four = lineWidth(tune, { view: 'staff', bars: 4 });
    const two = lineWidth(tune, { view: 'staff', bars: 2 });
    expect(two).toBeLessThan(four);
    // A wide sheet: all four bars on one line; a phone's: two and two; a very narrow one: one each.
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: four }))).toEqual([4]);
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: four - 1 }))).toEqual([3, 1]);
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: two }))).toEqual([2, 2]);
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: 200 }))).toEqual([1, 1, 1, 1]);
    // A cap keeps a line to that many bars however wide it is.
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: 2000, maxBars: 2 }))).toEqual([
      2, 2,
    ]);
    expect(barsPerLine(layoutPart(tune, { view: 'staff', width: 2000, maxBars: 4 }))).toEqual([4]);
    // Eight bars, four a line, on a sheet wide enough for four.
    const eight = parsePart(`${bars} | ${bars}`, { clef: 'treble' });
    expect(
      barsPerLine(
        layoutPart(eight, {
          view: 'staff',
          width: lineWidth(eight, { view: 'staff', bars: 4 }),
          maxBars: 4,
        })
      )
    ).toEqual([4, 4]);
  });

  it('lays the notes out bare, with no time signature or bar lines, where a symbol is shown by itself', () => {
    const layout = layoutPart(parsePart('h rh'), { view: 'rhythm', width: 300, bare: true });
    expect(of(layout, 'time')).toHaveLength(0);
    expect(of(layout, 'barline')).toHaveLength(0);
    expect(layout.events).toHaveLength(2);
  });

  it('takes a view given as a spec, the seam a tab view will use', () => {
    const sixLines: ViewSpec = {
      ...RHYTHM_VIEW,
      lines: [0, 8, 16, 24, 32, 40],
      placeNote: () => ({ y: 16, position: 4, ledgers: [] }),
    };
    const layout = layoutScore({ parts: [parsePart('q q h')] }, { view: sixLines, width: 400 });
    expect(of(layout, 'lines')[0]!.ys).toHaveLength(6);
    expect(of(layout, 'head').every((h) => h.y === 16 - RHYTHM_VIEW.top)).toBe(true);
  });

  it('puts a playhead at a time, gliding from one note to the next', () => {
    const layout = layoutPart(parsePart('q q h | w'), { view: 'rhythm', width: 600 });
    const [a, b, c, d] = layout.events;
    expect(playheadAt(layout, 0)).toEqual({ system: 0, x: a!.x, event: 0 });
    expect(playheadAt(layout, 0.125).x).toBeCloseTo((a!.x + b!.x) / 2);
    expect(playheadAt(layout, 0.5).x).toBeCloseTo(c!.x);
    expect(playheadAt(layout, 1).event).toBe(3);
    expect(playheadAt(layout, 1).x).toBeCloseTo(d!.x);
    expect(playheadAt(layout, 5)).toEqual({ system: 0, x: layout.measures[1]!.x2, event: null });
    expect(eventAt(layout, frac(3, 4))).toBe(2);
    expect(eventAt(layout, frac(3))).toBeNull();
  });
});

describe('the lane', () => {
  it('puts each event at its time, on one line, so it reaches a line on its beat', () => {
    const layout = layoutPart(parsePart('q q h | rq e e h'), {
      view: 'rhythm',
      width: 0,
      perWhole: 160,
      lead: 40,
    });
    expect(layout.systems).toHaveLength(1);
    expect(layout.lane).toEqual({ origin: 4 + 40, perWhole: 160 });
    const origin = layout.lane!.origin;
    const starts = [0, 0.25, 0.5, 1, 1.25, 1.375, 1.5];
    expect(layout.events.map((e) => e.x)).toEqual(starts.map((t) => origin + t * 160));
    expect(layout.events.map((e) => laneX(layout, toNumber(e.start)))).toEqual(
      layout.events.map((e) => e.x)
    );
    // No clef or time signature; a bar line just before each bar's end.
    expect(of(layout, 'clef')).toHaveLength(0);
    expect(of(layout, 'time')).toHaveLength(0);
    const bars = of(layout, 'barline');
    expect(bars.map((b) => b.x)).toEqual([origin + 160 - 11, origin + 320 - 11]);
    expect(bars.at(-1)!.style).toBe('final');
    expect(layout.width).toBe(origin + 320 + 4);
    // Rests drawn as rests; eighths beamed, as on a page.
    expect(of(layout, 'rest')).toHaveLength(1);
    expect(of(layout, 'beam')).toHaveLength(1);
  });

  it("scrolls by moving the whole lane: a time's x minus the playhead's x is the distance to the hit line", () => {
    const layout = layoutPart(parsePart('q q q q'), { view: 'rhythm', width: 0, perWhole: 100 });
    const at = (time: number, now: number) => laneX(layout, time) - laneX(layout, now);
    expect(at(0.5, 0.5)).toBe(0);
    expect(at(0.75, 0.5)).toBe(25);
    expect(laneX({}, 1)).toBe(0);
  });

  it("is a rhythm's only: a staff lane would drop the accidentals (C#4 drawn as a C), so it is refused", () => {
    const melody = parsePart('C#4:q C4:q D4:h');
    expect(() => layoutPart(melody, { view: 'staff', width: 0, perWhole: 100 })).toThrow(/lane/);
    // On a page the sharp is drawn; a rhythm lane of the same part has no pitches to show.
    expect(of(layoutPart(melody, { view: 'staff', width: 400 }), 'accidental')).toHaveLength(1);
    expect(layoutPart(melody, { view: 'rhythm', width: 0, perWhole: 100 }).events).toHaveLength(3);
  });
});
