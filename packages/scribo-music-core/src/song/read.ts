import { type ParseOptions, parseChordPro } from './chordpro.js';
import {
  annotationText,
  type BareBPlace,
  bareBPlaces,
  detectSongNotation,
  importNotation,
  isAnnotation,
} from './chords.js';
import type { Notation, Song } from './types.js';

export interface ReadOptions extends ParseOptions {
  /**
   * The notation the song was written in. Without it the notation is told
   * from the chords and the key, and a song that does not tell is `ambiguous`.
   */
  notation?: Notation;
}

/** What reading a song gave: the song, a question to ask first, or nothing. */
export type ReadResult =
  | {
      /** The song as it is stored: chords and key in English names. */
      song: Song;
      /**
       * The notation the song was read in: the one given, or else the one
       * its chords and key told. Null when nothing told, in a song with
       * neither a B nor an H, which is the same in every notation.
       */
      notation: Notation | null;
    }
  | {
      /**
       * The song has a `B` that is no `Bb`, and no `H`: a bare B is B natural
       * in English notation and B flat in Nordic, and `B#` is C in English and
       * B natural in Nordic. Ask, and read again with the answer as `notation`.
       */
      ambiguous: 'B';
      /** Where the B stands. */
      where: BareBPlace[];
    }
  | {
      /** The text holds no song: not one line of text or chords. */
      empty: true;
    };

/**
 * Whether a song has no line with text or a chord in it, as a file of
 * directives alone. Blank text is no text: a line of spaces is an empty line.
 */
export function isEmptySong(song: Pick<Song, 'sections'>): boolean {
  // An annotation without words, as of `{comment: }`, is no chord.
  const blank = (chord = ''): boolean =>
    (isAnnotation(chord) ? annotationText(chord) : chord).trim() === '';
  return song.sections.every((section) =>
    section.lines.every((line) =>
      line.every((segment) => blank(segment.chord) && segment.text.trim() === '')
    )
  );
}

/**
 * A parsed song, with chords and key as they were written, made ready to be
 * kept: converted to stored English names in the notation given or told by
 * the song. See {@link ReadResult} for the cases where there is no song to
 * keep yet.
 */
export function readSong(song: Song, options: Pick<ReadOptions, 'notation'> = {}): ReadResult {
  if (isEmptySong(song)) return { empty: true };
  if (options.notation) {
    return { song: importNotation(song, options.notation), notation: options.notation };
  }
  const notation = detectSongNotation(song);
  if (!notation) {
    const where = bareBPlaces(song);
    if (where.length > 0) return { ambiguous: 'B', where };
  }
  return { song: importNotation(song, notation ?? 'english'), notation };
}

/**
 * Reads a ChordPro file in one call: parses it, tells its notation from the
 * chords and the key, and gives the song in stored English names.
 *
 * ```ts
 * let result = readChordPro(text);
 * if ('ambiguous' in result) {
 *   // A bare B: only the writer knows. Ask, then read again.
 *   result = readChordPro(text, { notation: (await askIfBIsBFlat()) ? 'nordic' : 'english' });
 * }
 * if ('song' in result) save(result.song);
 * ```
 */
export function readChordPro(text: string, options: ReadOptions = {}): ReadResult {
  return readSong(parseChordPro(text, options), options);
}
