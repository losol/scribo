// The views a part can be laid out in, and what the layout asks of each: where
// its lines are, where a note sits up and down, where a rest hangs, which way
// a stem goes. The layout (./layout.ts) does the rest the same for every view,
// so a new view (guitar tablature: six lines, a pitch to a string and a fret
// by a tuning) is one more `ViewSpec`, not a new layout. See the README.
//
// Units: a staff's lines are 10 apart (a «space»), its top line at y = 0 and
// its bottom line at y = 40.

import { diatonicStep, type Pitch } from './pitch.js';
import type { Clef, NoteBase } from './score.js';

export type ViewKind = 'rhythm' | 'staff';

export const SPACE = 10;

/** Where a note goes in a view: its y, the ledger lines it needs, and its staff position (lines and spaces from the bottom line, 0). */
export interface NotePlace {
  y: number;
  position: number;
  ledgers: readonly number[];
}

export interface ViewSpec {
  kind: ViewKind;
  /** The ys of its lines. */
  lines: readonly number[];
  /** How high and low a system reaches at least (stems, ledger lines, room for marks); a system grows past them where a note's glyphs reach further. */
  top: number;
  bottom: number;
  /** A clef starts each system. */
  clef: boolean;
  /** Where a bar line starts and ends. */
  barTop: number;
  barBottom: number;
  /** The middle line's y: where a time signature's two numbers sit either side of. */
  middle: number;
  /** Where a note sits; a note without a pitch on the middle line. */
  placeNote(pitch: Pitch | undefined, clef: Clef): NotePlace;
  /** The y a rest of a value is drawn at: a whole rest hangs from it, a half rest sits on it, the others are centred on it. */
  restY(base: NoteBase): number;
  /** Whether a stem goes up from a note at this position. */
  stemUp(position: number): boolean;
}

/** The bottom line's note for each clef: E4 on the treble staff, G2 on the bass staff. */
export const CLEF_BOTTOM: Readonly<Record<Clef, Pick<Pitch, 'letter' | 'octave'>>> = {
  treble: { letter: 'E', octave: 4 },
  bass: { letter: 'G', octave: 2 },
};

/** The staff position of a pitch on a clef: lines and spaces from the bottom line, 0; the top line is 8. */
export const staffPosition = (clef: Clef, pitch: Pick<Pitch, 'letter' | 'octave'>): number =>
  diatonicStep(pitch) - diatonicStep(CLEF_BOTTOM[clef]);

/** A staff position's y: 5 up for each. */
export const yOfPosition = (position: number): number => 4 * SPACE - position * (SPACE / 2);

/** The ledger lines a position needs, as positions: the middle C under the treble staff needs one, at −2. */
export function ledgerPositions(position: number): number[] {
  const lines: number[] = [];
  for (let p = -2; p >= position; p -= 2) lines.push(p);
  for (let p = 10; p <= position; p += 2) lines.push(p);
  return lines;
}

/** Five lines and a clef: a melody with its pitches. */
export const STAFF_VIEW: ViewSpec = {
  kind: 'staff',
  lines: [0, 10, 20, 30, 40],
  top: -32,
  bottom: 76,
  clef: true,
  barTop: 0,
  barBottom: 40,
  middle: 20,
  placeNote(pitch, clef) {
    const position = pitch ? staffPosition(clef, pitch) : 4;
    return {
      y: yOfPosition(position),
      position,
      ledgers: ledgerPositions(position).map(yOfPosition),
    };
  },
  restY: (base) => (base === 1 ? 10 : 20),
  stemUp: (position) => position < 4,
};

/** One line, and every note on it: a line of rhythm alone. Stems go up. */
export const RHYTHM_VIEW: ViewSpec = {
  kind: 'rhythm',
  lines: [20],
  // Room over the stems and under the rests, for a page's marks.
  top: -28,
  bottom: 50,
  clef: false,
  barTop: 8,
  barBottom: 32,
  middle: 20,
  placeNote: () => ({ y: 20, position: 4, ledgers: [] }),
  restY: () => 20,
  stemUp: () => true,
};

export const VIEWS: Readonly<Record<ViewKind, ViewSpec>> = {
  rhythm: RHYTHM_VIEW,
  staff: STAFF_VIEW,
};
