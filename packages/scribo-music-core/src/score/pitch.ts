// A pitch as it is written: a letter, an accidental and an octave (scientific:
// the middle C is C4), so F♯4 and G♭4 are two notes on one key. The engine's
// own, small, so it needs no other package; its keys are written "C4", "F#4",
// "Bb3".

import { LETTER_SEMITONES } from '../note-letters.js';

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export type Letter = (typeof LETTERS)[number];

export interface Pitch {
  letter: Letter;
  /** −2 to 2: double flat to double sharp. */
  accidental: number;
  octave: number;
}

const SEMITONES: Readonly<Record<Letter, number>> = LETTER_SEMITONES;

/** A pitch from its key: "C4", "F#4", "Bb3", "C##4", "Ebb3". Null for text that is none. */
export function parsePitch(text: string): Pitch | null {
  const match = /^([A-G])(##|#|bb|b)?(-?\d)$/.exec(text);
  if (!match) return null;
  const sign = match[2] ?? '';
  const accidental = sign.startsWith('#') ? sign.length : sign.length > 0 ? -sign.length : 0;
  return { letter: match[1] as Letter, accidental, octave: Number(match[3]) };
}

export function pitchKey(pitch: Pitch): string {
  const sign = pitch.accidental > 0 ? '#'.repeat(pitch.accidental) : 'b'.repeat(-pitch.accidental);
  return `${pitch.letter}${sign}${pitch.octave}`;
}

/** The pitch's key on a piano, as a MIDI number: the middle C is 60. */
export const midiOf = (pitch: Pitch): number =>
  (pitch.octave + 1) * 12 + SEMITONES[pitch.letter] + pitch.accidental;

/** Steps of the scale from C0, letters only: what a staff counts in. */
export const diatonicStep = (pitch: Pick<Pitch, 'letter' | 'octave'>): number =>
  pitch.octave * 7 + LETTERS.indexOf(pitch.letter);
