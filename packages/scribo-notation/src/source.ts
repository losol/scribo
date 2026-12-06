import {
  NotationTextError,
  type Part,
  parsePart,
  type ViewKind,
} from '@eventuras/scribo-music-core/score';

/** The views a notation block can ask for by name. */
export const NOTATION_VIEWS: readonly ViewKind[] = ['rhythm', 'staff'];

/** Whether a text is the name of a view a block can ask for. */
export function isNotationView(text: unknown): text is ViewKind {
  return typeof text === 'string' && (NOTATION_VIEWS as readonly string[]).includes(text);
}

/** What a notation block's source reads as: a part to draw, or why it is none. */
export type NotationReading =
  | {
      ok: true;
      part: Part;
      /** The view it is drawn in: the one asked for, or the one the part suggests. */
      view: ViewKind;
    }
  | {
      ok: false;
      /** What is wrong, in words: `bar 2: adds up to 3/4, not 1/1`. */
      message: string;
      /** The bar it is in, from 1; 0 for the heading or the whole text. */
      bar: number;
    };

/**
 * The view a part is drawn in when the block asks for none: on a staff when
 * any note has a pitch, else as a line of rhythm.
 */
export function suggestedView(part: Part): ViewKind {
  const pitched = part.measures.some((measure) =>
    measure.events.some((event) => event.kind === 'note' && event.pitch !== undefined)
  );
  return pitched ? 'staff' : 'rhythm';
}

/**
 * Reads a block's source in the text format of `@eventuras/scribo-music-core/score`. It never throws: a
 * source that does not parse gives `ok: false` with the parser's message, so
 * the block can show its text and say what is wrong. Nothing is lost either
 * way; the source is kept as written.
 */
export function readNotation(source: string, view: ViewKind | null = null): NotationReading {
  try {
    const part = parsePart(source);
    return { ok: true, part, view: view ?? suggestedView(part) };
  } catch (error) {
    if (error instanceof NotationTextError) {
      return { ok: false, message: error.message, bar: error.bar };
    }
    return { ok: false, message: error instanceof Error ? error.message : String(error), bar: 0 };
  }
}

/** What a text alternative of a part names: its time signature and its number of bars. */
export interface NotationFacts {
  /** The time signature as written: `3/4`. */
  time: string;
  bars: number;
  view: ViewKind;
}

/** The facts a text alternative of a part is made from. */
export function notationFacts(part: Part, view: ViewKind): NotationFacts {
  return { time: `${part.time.beats}/${part.time.beatValue}`, bars: part.measures.length, view };
}
