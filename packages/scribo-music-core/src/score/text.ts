// A small text format, so a tune written in code is short and can be read:
//
//   3/4 | E4:q G4:q E4:q | D4:h. | C4:q. D4:e E4:q | C4:h. |
//
// Bars are split by «|». Before the first bar, optionally, a time signature
// ("3/4"; else the one given), a key signature ("K:1" one sharp, "K:-1" one
// flat) and a clef ("treble", "bass"). An event is a letter for its value
// (w h q e s: whole, half, quarter, eighth, sixteenth), one or two dots after
// it for a dotted one, «r» before it for a rest, and «~» after it for a note
// tied to the next. A note of a melody has its pitch first and a colon:
// "C4:q", "F#4:h.", "Bb3:e~". A line of rhythm alone has none: "q q h | w".
//
// Not ABC: ABC's lengths are relative to a default and its pitches to the
// octave of the letter's case, which reads less plainly in a line of code.

import { equals, sum } from './fraction.js';
import { parsePitch, pitchKey } from './pitch.js';
import {
  barLength,
  type Clef,
  type Duration,
  durationValue,
  type KeySignature,
  type NoteBase,
  type Part,
  type ScoreEvent,
  type TimeSignature,
  validateScore,
} from './score.js';

const LETTER_BASE: Readonly<Record<string, NoteBase>> = { w: 1, h: 2, q: 4, e: 8, s: 16 };
const BASE_LETTER: Readonly<Record<NoteBase, string>> = { 1: 'w', 2: 'h', 4: 'q', 8: 'e', 16: 's' };

export class NotationTextError extends Error {
  constructor(
    message: string,
    /** The bar it is in, from 1; 0 for the heading. */
    readonly bar: number
  ) {
    super(bar > 0 ? `bar ${bar}: ${message}` : message);
    this.name = 'NotationTextError';
  }
}

export interface ParseOptions {
  /** The part's id; "1" if not given. */
  id?: string;
  /** The time signature where the text has none; 4/4 if not given. */
  time?: TimeSignature;
  clef?: Clef;
}

/** One event from its text, or null for text that is none. */
export function parseEvent(token: string): ScoreEvent | null {
  const match = /^(?:([A-G](?:##|#|bb|b)?-?\d):)?(r)?([whqes])(\.{0,2})(~)?$/.exec(token);
  if (!match) return null;
  const [, pitchText, rest, letter, dots, tie] = match;
  const duration: Duration = { base: LETTER_BASE[letter!]!, dots: dots!.length as 0 | 1 | 2 };
  if (rest) return pitchText || tie ? null : { kind: 'rest', duration };
  const pitch = pitchText ? parsePitch(pitchText) : null;
  if (pitchText && !pitch) return null;
  return {
    kind: 'note',
    duration,
    ...(pitch ? { pitch } : {}),
    ...(tie ? { tie: true as const } : {}),
  };
}

/**
 * A part from its text. Throws a NotationTextError where a token is no event
 * or a bar doesn't add up to the time signature: written in code, a line that
 * doesn't add up is a mistake to find at once.
 */
export function parsePart(text: string, options: ParseOptions = {}): Part {
  const chunks = text.split('|').map((chunk) => chunk.trim());
  let time = options.time ?? { beats: 4, beatValue: 4 };
  let key: KeySignature | undefined;
  let clef = options.clef;
  // The heading: tokens before the first event, in the first chunk.
  const first = (chunks[0] ?? '').split(/\s+/).filter(Boolean);
  while (first.length > 0) {
    const token = first[0]!;
    const meter = /^(\d+)\/(1|2|4|8|16)$/.exec(token);
    const keyMatch = /^K:(-?[0-7])$/.exec(token);
    if (meter) time = { beats: Number(meter[1]), beatValue: Number(meter[2]) as NoteBase };
    else if (keyMatch) key = { fifths: Number(keyMatch[1]) };
    else if (token === 'treble' || token === 'bass') clef = token;
    else break;
    first.shift();
  }
  chunks[0] = first.join(' ');
  // A bar line may open and close the bars; an empty bar between two is a mistake.
  if (chunks[0] === '') chunks.shift();
  if (chunks.at(-1) === '') chunks.pop();
  const bar = barLength(time);
  const measures = chunks.map((chunk, index) => {
    if (chunk === '') throw new NotationTextError('empty', index + 1);
    const events = chunk.split(/\s+/).map((token) => {
      const event = parseEvent(token);
      if (!event) throw new NotationTextError(`not an event: «${token}»`, index + 1);
      return event;
    });
    const length = sum(events.map((event) => durationValue(event.duration)));
    if (!equals(length, bar))
      throw new NotationTextError(
        `adds up to ${length.n}/${length.d}, not ${bar.n}/${bar.d}`,
        index + 1
      );
    return { events };
  });
  if (measures.length === 0) throw new NotationTextError('no bars', 0);
  const part: Part = {
    id: options.id ?? '1',
    time,
    ...(key ? { key } : {}),
    ...(clef ? { clef } : {}),
    measures,
  };
  const problems = validateScore({ parts: [part] });
  if (problems.length > 0) throw new NotationTextError(problems[0]!.message, problems[0]!.measure);
  return part;
}

/** An event as text: the inverse of parseEvent. */
export function formatEvent(event: ScoreEvent): string {
  const value = `${BASE_LETTER[event.duration.base]}${'.'.repeat(event.duration.dots)}`;
  if (event.kind === 'rest') return `r${value}`;
  return `${event.pitch ? `${pitchKey(event.pitch)}:` : ''}${value}${event.tie ? '~' : ''}`;
}

/** A part as text, its time signature (and key and clef where it has them) first: parsePart reads it back to the same part. */
export function formatPart(part: Part): string {
  const heading = [
    `${part.time.beats}/${part.time.beatValue}`,
    ...(part.key ? [`K:${part.key.fifths}`] : []),
    ...(part.clef ? [part.clef] : []),
  ].join(' ');
  return `${heading} | ${part.measures.map((measure) => measure.events.map(formatEvent).join(' ')).join(' | ')}`;
}
