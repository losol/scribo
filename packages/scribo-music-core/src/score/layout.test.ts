// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type Glyph, type Layout, layoutPart } from './layout';
import { parsePart } from './text';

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
      for (let run = 0; run < 3; run++) {
        const start = performance.now();
        layoutPart(part, { view: 'staff', width: 600 });
        best = Math.min(best, performance.now() - start);
      }
      return best;
    };
    // Four times the bars: about four times the time when linear, sixteen when quadratic.
    const ratio = time(4000) / time(1000);
    expect(ratio).toBeLessThan(8);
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
