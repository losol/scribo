// The score: what is written, for any instrument, apart from how it is laid
// out or drawn. A score has parts; a part has a time signature (a key
// signature if it wants one), a clef where it is read on a staff, and
// measures of events. An event is a note or a rest (a chord is to come, as one
// more kind) with a duration as an exact fraction of a whole note; a note may
// have a pitch, and a line of rhythm alone has none.

import { add, equals, type Fraction, format, frac, mul, sum, ZERO } from './fraction.js';
import type { Pitch } from './pitch.js';

/** A note value by its denominator: 1 whole, 2 half, 4 quarter, 8 eighth, 16 sixteenth. */
export type NoteBase = 1 | 2 | 4 | 8 | 16;
export const NOTE_BASES: readonly NoteBase[] = [1, 2, 4, 8, 16];

export interface Duration {
  base: NoteBase;
  /** 0, 1 or 2 dots: each adds half of what came before. */
  dots: 0 | 1 | 2;
}

/** A duration as a fraction of a whole note: a dotted quarter is 3/8. */
export function durationValue({ base, dots }: Duration): Fraction {
  // 1/base × (2 − 1/2^dots)
  return mul(frac(1, base), frac(2 ** (dots + 1) - 1, 2 ** dots));
}

export interface NoteEvent {
  kind: 'note';
  duration: Duration;
  /** Absent in a line of rhythm alone. */
  pitch?: Pitch;
  /** Tied to the next note: one sound, held over. */
  tie?: true;
}

export interface RestEvent {
  kind: 'rest';
  duration: Duration;
}

/** What a measure holds, in order. A chord (several pitches on one stem) is to be one more kind here. */
export type ScoreEvent = NoteEvent | RestEvent;

export interface TimeSignature {
  /** The top number: beats in a bar. */
  beats: number;
  /** The bottom number: the note value a beat is (4: a quarter). */
  beatValue: NoteBase;
}

/** A key signature, as sharps (positive) or flats (negative) from C major: G major is 1, F major −1. */
export interface KeySignature {
  fifths: number;
}

export type Clef = 'treble' | 'bass';

export interface Measure {
  events: readonly ScoreEvent[];
}

export interface Part {
  id: string;
  time: TimeSignature;
  key?: KeySignature;
  /** The clef it is read in on a staff; absent, treble. */
  clef?: Clef;
  measures: readonly Measure[];
}

export interface Score {
  title?: string;
  parts: readonly Part[];
}

/** A bar's length as a fraction of a whole note: 4/4 is 1, 3/4 is 3/4. */
export const barLength = (time: TimeSignature): Fraction => frac(time.beats, time.beatValue);
/** A beat's length: a quarter (1/4) in 4/4 and 3/4. */
export const beatLength = (time: TimeSignature): Fraction => frac(1, time.beatValue);

export const measureLength = (measure: Measure): Fraction =>
  sum(measure.events.map((event) => durationValue(event.duration)));

export interface ScoreProblem {
  part: string;
  /** The measure, counted from 1. */
  measure: number;
  message: string;
}

/** What is wrong with a score: a bar that doesn't add up to its time signature, a tie to nothing or to another pitch. Empty when it is right. */
export function validateScore(score: Score): ScoreProblem[] {
  const problems: ScoreProblem[] = [];
  for (const part of score.parts) {
    const bar = barLength(part.time);
    if (part.measures.length === 0)
      problems.push({ part: part.id, measure: 0, message: 'no measures' });
    const flat = part.measures.flatMap((measure) => measure.events);
    part.measures.forEach((measure, index) => {
      const length = measureLength(measure);
      if (!equals(length, bar))
        problems.push({
          part: part.id,
          measure: index + 1,
          message: `has ${format(length)}, not ${format(bar)}`,
        });
    });
    flat.forEach((event, index) => {
      if (event.kind !== 'note' || !event.tie) return;
      const next = flat[index + 1];
      const message =
        next?.kind !== 'note'
          ? 'a tie to no note'
          : !samePitch(event.pitch, next.pitch)
            ? 'a tie to a note of another pitch'
            : null;
      if (message)
        problems.push({ part: part.id, measure: measureOfEvent(part, index) + 1, message });
    });
  }
  return problems;
}

// A tie holds one sound over, so it joins a pitch to the same pitch spelled the
// same way (it is drawn level, from one head to the next), or a rhythm note to
// a rhythm note. C#4 to Db4 is not taken: one key, but two places on a staff.
const samePitch = (a: Pitch | undefined, b: Pitch | undefined): boolean =>
  a === undefined || b === undefined
    ? a === b
    : a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave;

const measureOfEvent = (part: Part, index: number): number => {
  let seen = 0;
  for (let m = 0; m < part.measures.length; m++) {
    seen += part.measures[m]!.events.length;
    if (index < seen) return m;
  }
  return part.measures.length - 1;
};

/** An event where it falls in its part: its place in the part, its measure, and when it starts and how long it lasts (whole notes from the part's start). */
export interface TimedEvent {
  event: ScoreEvent;
  index: number;
  measure: number;
  /** Its place in its measure. */
  inMeasure: number;
  start: Fraction;
  duration: Fraction;
}

/** Every event of a part in order, timed. */
export function timeline(part: Part): TimedEvent[] {
  const timed: TimedEvent[] = [];
  let start = ZERO;
  part.measures.forEach((measure, m) => {
    measure.events.forEach((event, inMeasure) => {
      const duration = durationValue(event.duration);
      timed.push({ event, index: timed.length, measure: m, inMeasure, start, duration });
      start = add(start, duration);
    });
  });
  return timed;
}

/** The part's whole length, in whole notes. */
export const partLength = (part: Part): Fraction => sum(part.measures.map(measureLength));

/** Whether a fraction lies on a beat of a time signature, counted from the bar's start. */
export function onBeat(time: TimeSignature, at: Fraction): boolean {
  const beat = beatLength(time);
  const beats = frac(at.n * beat.d, at.d * beat.n);
  return beats.d === 1;
}
