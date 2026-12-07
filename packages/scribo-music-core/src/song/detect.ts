import { isChordLine, parseLyricLine, SECTION_LABEL } from './chordpro.js';
import { isAnnotation, parseChord } from './chords.js';

/** The two ways of writing a song as text that this package reads. */
export type SongTextFormat = 'chordpro' | 'chords-over-lyrics';

/**
 * The longest text, in characters, that {@link detectSongFormat} takes for a
 * song. A song is a few thousand characters; text much longer than this is a
 * document or a log, and is not read at all, so pasting it stays cheap.
 */
export const SONG_TEXT_LIMIT = 100_000;

// Directives that say what a song is, but not how it is laid out.
const FACT_DIRECTIVES = new Set([
  'title',
  't',
  'subtitle',
  'st',
  'artist',
  'composer',
  'lyricist',
  'album',
  'year',
  'copyright',
  'key',
  'capo',
  'tempo',
  'time',
  'duration',
  'meta',
  'comment',
  'c',
  'comment_italic',
  'ci',
  'comment_box',
  'cb',
  'highlight',
]);

// Directives that lay out a song: its environments, in their long and short forms.
const SECTION_DIRECTIVES = new Set([
  'chorus',
  'sov',
  'eov',
  'soc',
  'eoc',
  'sob',
  'eob',
  'sot',
  'eot',
]);

const DIRECTIVE_NAME = /^\{\s*([a-z_]+)(?=[\s:}])/i;

/** What a line of text is to a song: a directive of one kind or another, or not. */
function directiveOf(line: string): 'fact' | 'section' | null {
  const text = line.trim();
  if (!text.startsWith('{') || !text.endsWith('}')) return null;
  const name = DIRECTIVE_NAME.exec(text)?.[1]?.toLowerCase();
  if (!name) return null;
  if (SECTION_DIRECTIVES.has(name) || /^(start|end)_of_\w+$/.test(name)) return 'section';
  return FACT_DIRECTIVES.has(name) ? 'fact' : null;
}

interface InlineChords {
  /** How many chords in brackets the line holds. */
  count: number;
  /**
   * Whether one of them stands as a chord does in a song: after words, or
   * right before one. `[A] the morning ferry`, as in a list of choices, does
   * not.
   */
  songlike: boolean;
}

/** The chords in brackets in a line of ChordPro, as `parseLyricLine` reads them. */
function inlineChordsOf(line: string): InlineChords {
  // Cheap first: most lines of prose have no bracket at all.
  if (!line.includes('[')) return { count: 0, songlike: false };
  let count = 0;
  let songlike = false;
  let wordsBefore = false;
  for (const segment of parseLyricLine(line)) {
    const chord = segment.chord?.trim();
    // `[A](https://…)` is a link in Markdown.
    if (chord && !isAnnotation(chord) && !segment.text.startsWith('(')) {
      if (parseChord(chord, 'mixed') !== null) {
        count++;
        if (wordsBefore || /^\S/.test(segment.text)) songlike = true;
      }
    }
    if (segment.text.trim() !== '') wordsBefore = true;
  }
  return { count, songlike: songlike || count > 1 };
}

/** Whether the text reads as ChordPro; see {@link detectSongFormat}. */
function looksLikeChordPro(lines: string[]): boolean {
  let facts = 0;
  let sections = 0;
  let content = 0;
  let chordLines = 0;
  let songlike = false;
  for (const line of lines) {
    const directive = directiveOf(line);
    if (directive === 'fact') facts++;
    else if (directive === 'section') sections++;
    else if (line.trim() !== '' && !line.trimStart().startsWith('#')) {
      content++;
      const chords = inlineChordsOf(line);
      if (chords.count > 0) chordLines++;
      if (chords.songlike) songlike = true;
    }
  }
  if (content === 0) return false;
  if (sections > 0) return true;
  if (facts > 0 && chordLines > 0) return true;
  return chordLines >= 2 && songlike;
}

/** Whether the text reads as chords over lyrics; see {@link detectSongFormat}. */
function looksLikeChordsOverLyrics(lines: string[]): boolean {
  let labels = 0;
  let pairs = 0;
  let wide = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (line.trim() === '') continue;
    const chordLine = isChordLine(line);
    if (!chordLine && SECTION_LABEL.test(line)) {
      labels++;
      continue;
    }
    if (!chordLine) continue;
    // Paired as `parseChordsOverLyrics` pairs: with the very next line, if it holds words.
    const next = lines[index + 1];
    if (next === undefined || next.trim() === '' || isChordLine(next) || SECTION_LABEL.test(next)) {
      continue;
    }
    pairs++;
    if (line.trim().split(/\s+/).length > 1) wide = true;
    index++;
  }
  return pairs > 0 && (wide || labels > 0);
}

/**
 * Whether a text is a song, and in which of the two forms this package reads:
 * `'chordpro'` for {@link parseChordPro}, `'chords-over-lyrics'` for
 * {@link parseChordsOverLyrics}, or null when it is not a song. Meant for a
 * paste, where text that is no song must be left as text, so it asks for
 * more than one hint:
 *
 * - Text of one line is never a song, nor is text longer than
 *   {@link SONG_TEXT_LIMIT}.
 * - **ChordPro** is a section environment (`{start_of_chorus}`, `{soc}`,
 *   `{chorus}`, …) with a line of words or chords; or a fact (`{title}`,
 *   `{key}`, `{capo}`, …) with a line that has a chord in brackets; or two
 *   lines with chords in brackets, one of them standing as in a song: two
 *   chords in a line, or a chord after words or right before a word. Brackets
 *   that hold no chord (`[sic]`, `[1]`, `[Verse 1]`), a chord name as a
 *   Markdown link (`[A](…)`) and `[A] the morning ferry`, as a lettered
 *   choice, do not count.
 * - **Chords over lyrics** is a line of chords alone right above a line of
 *   words, where the chord line has two chords or more, or the text has a
 *   section label (`[Verse 1]`, `Chorus:`, `Refreng`). A word such as `A` on
 *   a line of its own, or an outline lettered A, B, C, is no song.
 *
 * ChordPro is tried first. The rule is a heuristic: two lines of prose such
 * as `Pick [A] or [B].` can still pass for ChordPro.
 */
export function detectSongFormat(text: string): SongTextFormat | null {
  if (text.length > SONG_TEXT_LIMIT) return null;
  const lines = text.split(/\r?\n/);
  if (lines.filter((line) => line.trim() !== '').length < 2) return null;
  if (looksLikeChordPro(lines)) return 'chordpro';
  if (looksLikeChordsOverLyrics(lines)) return 'chords-over-lyrics';
  return null;
}
