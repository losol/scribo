// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type Glyph, HEAD, type Layout, layoutPart } from './layout.js';
import { parsePart } from './text.js';
import { RHYTHM_VIEW, STAFF_VIEW, type ViewSpec } from './views.js';

// Made up for these tests: four bars, repeated, with beams, dots, a tie, rests and accidentals.
const BARS = [
  'G4:q A4:e B4:e C5:q. D5:e',
  'E4:h~ E4:q rq',
  'F4:e F#4:e G4:s A4:s B4:s C5:s D5:q Bb4:q',
  'rh A3:q. B3:e',
];
const long = (bars: number) =>
  parsePart(
    `4/4 K:1 | ${Array.from({ length: bars }, (_, i) => BARS[i % BARS.length]).join(' | ')}`
  );

/** The furthest right a glyph reaches. */
function rightOf(glyph: Glyph): number {
  const reach = glyph as { x?: number; x1?: number; x2?: number };
  return Math.max(reach.x ?? 0, reach.x1 ?? 0, reach.x2 ?? 0);
}

const fingerprint = (layout: Layout) =>
  createHash('sha256').update(JSON.stringify(layout)).digest('hex');

describe('a long score', () => {
  it('is laid out exactly as it was before its events were put in their measures in one pass', () => {
    // Recorded from the layout before the change; any difference in any glyph changes it.
    const layout = layoutPart(long(400), { view: 'staff', width: 600 });
    expect(layout.glyphs.length).toBe(5702);
    expect(fingerprint(layout)).toBe(
      '08a667d067aecb430429adf0cf8bd393be6471d209ad654d6516b595a37e02da'
    );
  });

  it('takes time in step with its length, not with its length squared', () => {
    const time = (bars: number) => {
      const part = long(bars);
      layoutPart(part, { view: 'staff', width: 600 });
      let best = Infinity;
      for (let run = 0; run < 7; run++) {
        const start = performance.now();
        layoutPart(part, { view: 'staff', width: 600 });
        best = Math.min(best, performance.now() - start);
      }
      return best;
    };
    // Sixteen times the bars: about sixteen times the time when linear, 256 when quadratic.
    // The bound is their geometric mean, so a busy CI runner has four times the room on
    // either side; four times the bars against a bound of ten left too little.
    const ratio = time(4000) / time(250);
    expect(ratio).toBeLessThan(64);
  });
});
describe('a bar wider than the width asked for', () => {
  const crowded = parsePart(`4/4 | ${Array.from({ length: 16 }, () => 'C5:s').join(' ')}`);

  it('is not squeezed, and the width given back holds all of it', () => {
    const layout = layoutPart(crowded, { view: 'staff', width: 200 });
    const right = Math.max(...layout.glyphs.map(rightOf));
    expect(right).toBeGreaterThan(200);
    expect(layout.width).toBeGreaterThanOrEqual(right);
    for (const system of layout.systems) expect(system.x2).toBeLessThan(layout.width);
  });

  it('leaves the width as asked where everything fits', () => {
    const melody = parsePart('3/4 | E4:q G4:q E4:q | D4:h. | C4:q. D4:e E4:q | C4:h.');
    for (const view of ['staff', 'rhythm'] as const) {
      expect(layoutPart(melody, { view, width: 600 }).width).toBe(600);
      expect(layoutPart(crowded, { view, width: 2000 }).width).toBe(2000);
    }
  });
});

describe('a double sharp and a double flat', () => {
  const headsOf = (text: string) => {
    const layout = layoutPart(parsePart(text), { view: 'staff', width: 600 });
    return {
      heads: layout.glyphs.filter((glyph) => glyph.kind === 'head').map((head) => head.x),
      signs: layout.glyphs
        .filter((glyph) => glyph.kind === 'accidental')
        .map((glyph) => (glyph.kind === 'accidental' ? glyph.sign : null)),
    };
  };

  it('are written with their own sign', () => {
    expect(headsOf('4/4 | C##4:q Ebb4:q C4:h').signs).toEqual([2, -2]);
  });

  it('give a double flat the room of its two flats, and a double sharp the room of a sharp', () => {
    const flat = headsOf('4/4 | C4:q Eb4:q C4:h').heads;
    const doubleFlat = headsOf('4/4 | C4:q Ebb4:q C4:h').heads;
    const sharp = headsOf('4/4 | C4:q E#4:q C4:h').heads;
    const doubleSharp = headsOf('4/4 | C4:q E##4:q C4:h').heads;
    // The head after a double flat is further on, by the second flat's width.
    expect(doubleFlat[1]! - flat[1]!).toBeGreaterThanOrEqual(7);
    expect(doubleSharp).toEqual(sharp);
  });
});

describe('a note far above or below the staff', () => {
  /** Where a glyph reaches up and down, from the points the layout gives it. */
  const reach = (glyph: Glyph): [number, number] | null => {
    switch (glyph.kind) {
      case 'head':
        return [glyph.y - HEAD.ry, glyph.y + HEAD.ry];
      case 'ledger':
      case 'accidental':
      case 'tie':
      case 'dot':
        return [glyph.y, glyph.y];
      case 'stem':
        return [Math.min(glyph.y1, glyph.y2), Math.max(glyph.y1, glyph.y2)];
      case 'beam':
        return [glyph.y, glyph.y];
      default:
        return null;
    }
  };

  const fits = (layout: Layout) => {
    layout.systems.forEach((system, index) => {
      const next = layout.systems[index + 1];
      if (next) expect(next.top).toBeGreaterThanOrEqual(system.bottom);
    });
    expect(layout.systems[0]!.top).toBeGreaterThanOrEqual(0);
    expect(layout.systems.at(-1)!.bottom).toBeLessThanOrEqual(layout.height);
    for (const glyph of layout.glyphs) {
      const span = reach(glyph);
      if (!span) continue;
      const system = layout.systems[glyph.system]!;
      expect(span[0], JSON.stringify(glyph)).toBeGreaterThan(system.top);
      expect(span[1], JSON.stringify(glyph)).toBeLessThan(system.bottom);
    }
  };

  it('is held inside its system, and the systems are stacked clear of each other', () => {
    for (const text of [
      '4/4 | C3:w',
      '4/4 | C7:w',
      '4/4 bass | C1:w | C5:w',
      '4/4 | C3:q D3:q E3:q F3:q | A6:e B6:e C7:e D7:e Bb6:h | G4:w | Eb3:h~ Eb3:h',
    ]) {
      for (const width of [600, 120]) fits(layoutPart(parsePart(text), { view: 'staff', width }));
    }
  });

  it('leaves the layout as it was where everything is within the reach of the staff', () => {
    const layout = layoutPart(parsePart('4/4 | C4:w | A3:q B3:q C6:q A5:q'), {
      view: 'staff',
      width: 120,
    });
    expect(layout.systems.map((system) => [system.y, system.top, system.bottom])).toEqual([
      [32, 0, 108],
      [152, 120, 228],
    ]);
    expect(layout.height).toBe(228);
  });

  it('moves every glyph of a system down by the room a high note takes above it', () => {
    const low = layoutPart(parsePart('4/4 | C4:w | C4:w'), { view: 'staff', width: 120 });
    const high = layoutPart(parsePart('4/4 | C7:w | C4:w'), { view: 'staff', width: 120 });
    const grown = high.systems[0]!.y - low.systems[0]!.y;
    expect(grown).toBeGreaterThan(0);
    expect(high.systems[1]!.y - low.systems[1]!.y).toBe(grown);
    expect(high.height - low.height).toBe(grown);
    const firstHead = (layout: Layout) =>
      layout.glyphs.find((glyph) => glyph.kind === 'head' && glyph.system === 1);
    expect((firstHead(high) as { y: number }).y - (firstHead(low) as { y: number }).y).toBe(grown);
  });

  it('is held inside a lane too', () => {
    const tall: ViewSpec = {
      ...RHYTHM_VIEW,
      placeNote: (pitch) =>
        pitch ? STAFF_VIEW.placeNote(pitch, 'treble') : RHYTHM_VIEW.placeNote(pitch, 'treble'),
    };
    const lane = layoutPart(parsePart('4/4 | C3:q C7:q h'), {
      view: tall,
      width: 0,
      perWhole: 200,
    });
    fits(lane);
    const plain = layoutPart(parsePart('4/4 | q q h'), { view: 'rhythm', width: 0, perWhole: 200 });
    expect(plain.height).toBe(RHYTHM_VIEW.bottom - RHYTHM_VIEW.top);
  });
});
