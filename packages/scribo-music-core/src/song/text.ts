import { formatChordPro } from './chordpro.js';
import { annotationText, isAnnotation } from './chords.js';
import type { Segment, Song, SongLine } from './types.js';

export interface SongTextOptions {
  /**
   * Whether to write the chords, on a line of their own above the text they
   * belong to. Without them the song is its lyrics. On by default.
   */
  chords?: boolean;
}

const mark = (segment: Segment): string =>
  segment.chord === undefined
    ? ''
    : isAnnotation(segment.chord)
      ? `(${annotationText(segment.chord)})`
      : segment.chord;

/** A line as a chord line and a lyric line, each chord above the text it belongs to. */
function chordsOverLyrics(line: SongLine): [chords: string, lyrics: string] {
  let chords = '';
  let lyrics = '';
  for (const segment of line) {
    const chord = mark(segment);
    if (chord) {
      // A chord starts at the column of its text, and after the chord before it.
      // Where the chord before reaches this column, the text is moved a
      // column further, so that the two chords do not run together.
      if (chords !== '' && chords.length >= lyrics.length) {
        lyrics = lyrics.padEnd(chords.length + 1);
      }
      chords = chords.padEnd(lyrics.length) + chord;
    }
    lyrics += segment.text;
  }
  return [chords.trimEnd(), lyrics.trimEnd()];
}

/**
 * A song as plain text, for search, sharing or print: the title, then each
 * section under its label, with chords over the lyrics. To show it transposed
 * or in another notation, pass it through `viewSong` first.
 */
export function formatSongText(song: Song, options: SongTextOptions = {}): string {
  const withChords = options.chords ?? true;
  const blocks: string[] = [];
  const head = [song.title, song.meta.subtitle, song.meta.artist].filter(Boolean);
  if (head.length > 0) blocks.push(head.join('\n'));
  for (const section of song.sections) {
    const out: string[] = [];
    if (section.label) out.push(section.label);
    for (const line of section.lines) {
      if (section.kind === 'tab') {
        out.push(line.map((segment) => segment.text).join(''));
        continue;
      }
      const [chords, lyrics] = chordsOverLyrics(line);
      const only = line.length === 1 ? line[0] : undefined;
      if (only?.chord && isAnnotation(only.chord) && only.text === '') {
        out.push(`(${annotationText(only.chord)})`);
      } else if (!withChords) {
        out.push(
          line
            .map((segment) => segment.text)
            .join('')
            .trimEnd()
        );
      } else {
        if (chords) out.push(chords);
        if (lyrics || !chords) out.push(lyrics);
      }
    }
    if (out.length > 0) blocks.push(out.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

const FENCE_LANGUAGE = 'chordpro';

/**
 * A song as Markdown: a fenced code block with the language `chordpro`,
 * holding the song as ChordPro. Any Markdown tool shows it as code, and an
 * editor with this package's extension reads it back as a song.
 */
export function formatSongMarkdown(song: Song): string {
  const chordPro = formatChordPro(song).trimEnd();
  const longest = Math.max(2, ...(chordPro.match(/`{3,}/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}${FENCE_LANGUAGE}\n${chordPro}\n${fence}`;
}

/**
 * The songs in a Markdown text: the content of every fenced `chordpro` block,
 * as ChordPro text for `parseChordPro`. An unclosed block runs to the end.
 *
 * Only blocks of the text itself count. A `chordpro` fence inside another
 * fenced block, such as an example in a longer fence, is that block's content.
 */
export function chordProBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  // The open fence: its character, its length, and the lines of a song.
  let fence: { mark: string; length: number; lines: string[] | null } | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
    const run = match?.[1] ?? '';
    const info = (match?.[2] ?? '').trim();
    if (fence === null) {
      // The info string of a backtick fence holds no backtick; such a line is text.
      if (!match || (run.startsWith('`') && info.includes('`'))) continue;
      const song = run.startsWith('`') && info.toLowerCase() === FENCE_LANGUAGE;
      fence = { mark: run.charAt(0), length: run.length, lines: song ? [] : null };
    } else if (match && run.startsWith(fence.mark) && run.length >= fence.length && info === '') {
      if (fence.lines) blocks.push(fence.lines.join('\n'));
      fence = null;
    } else {
      fence.lines?.push(line);
    }
  }
  if (fence?.lines) blocks.push(fence.lines.join('\n'));
  return blocks;
}
