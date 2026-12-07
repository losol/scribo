import { parseChord } from './chords.js';
import type { SectionKind, Segment, Song, SongLine, SongMeta, SongSection } from './types.js';

// Maps, not objects: a directive is named by the text of a file, and
// `{constructor}` must not find a member of Object.prototype.
const ENVIRONMENT = new Map<string, SectionKind>([
  ['verse', 'verse'],
  ['chorus', 'chorus'],
  ['bridge', 'bridge'],
  ['tab', 'tab'],
]);
const START_SHORT = new Map<string, SectionKind>([
  ['sov', 'verse'],
  ['soc', 'chorus'],
  ['sob', 'bridge'],
  ['sot', 'tab'],
]);
const END_SHORT = new Map<string, SectionKind>([
  ['eov', 'verse'],
  ['eoc', 'chorus'],
  ['eob', 'bridge'],
  ['eot', 'tab'],
]);

const DIRECTIVE = /^\s*\{\s*([^}:\s]+)\s*(?::\s*|\s+)?(.*?)\s*\}\s*$/;

export interface ParseOptions {
  /** The title of a song that names none. */
  titleFallback?: string;
}

/**
 * A backslash before `[`, `]` or `\` makes it a plain character, so that
 * lyrics can hold brackets: `\[sic\]`. ChordPro itself has no agreed way to
 * write a literal bracket; this is the escape this package reads and writes.
 */
const escapeBrackets = (text: string): string => text.replace(/[\\[\]]/g, '\\$&');

/**
 * One line of lyrics with chords in brackets, `Foo [Am]bar [*Slowly]baz`, as
 * segments. A `[` without a `]` is plain text, and so is a bracket with a
 * backslash before it.
 */
export function parseLyricLine(line: string): SongLine {
  const segments: Segment[] = [];
  let current: Segment = { text: '' };
  const push = () => {
    if (current.chord !== undefined || current.text !== '') segments.push(current);
  };
  // What follows `from` up to the bracket that closes a chord, or null.
  const chordAt = (from: number): { chord: string; end: number } | null => {
    let chord = '';
    for (let index = from; index < line.length; index++) {
      const char = line.charAt(index);
      if (char === '\\' && /[\\[\]]/.test(line.charAt(index + 1))) {
        chord += line.charAt(++index);
      } else if (char === '[') {
        return null;
      } else if (char === ']') {
        return chord === '' ? null : { chord, end: index + 1 };
      } else {
        chord += char;
      }
    }
    return null;
  };
  for (let index = 0; index < line.length; index++) {
    const char = line.charAt(index);
    if (char === '\\' && /[\\[\]]/.test(line.charAt(index + 1))) {
      current.text += line.charAt(++index);
      continue;
    }
    const found = char === '[' ? chordAt(index + 1) : null;
    if (!found) {
      current.text += char;
      continue;
    }
    push();
    current = { chord: found.chord.trim(), text: '' };
    index = found.end - 1;
  }
  push();
  return segments;
}

/** A line of a song as ChordPro text: the inverse of {@link parseLyricLine}. */
export function formatLyricLine(line: SongLine): string {
  return line
    .map(
      (segment) =>
        (segment.chord !== undefined ? `[${escapeBrackets(segment.chord)}]` : '') +
        escapeBrackets(segment.text)
    )
    .join('');
}

function setMeta(meta: SongMeta, name: string, value: string): boolean {
  switch (name) {
    case 'artist':
    case 'subtitle':
    case 'key':
    case 'time':
      meta[name] = value;
      return true;
    case 'st':
      meta.subtitle = value;
      return true;
    case 'capo':
    case 'tempo': {
      const number = Number.parseInt(value, 10);
      if (Number.isFinite(number)) {
        meta[name] = number;
        return true;
      }
      return false;
    }
    default:
      return false;
  }
}

/**
 * Reads a song in ChordPro. Supported: `{title}`, `{subtitle}`, `{artist}`,
 * `{key}`, `{capo}`, `{tempo}`, `{time}` and `{meta: name value}`; the verse,
 * chorus, bridge and tab environments in their long and short forms, with an
 * optional label; `{comment}`; `{chorus}`; and chords and annotations in
 * brackets. Lines outside an environment form an unlabelled section that runs
 * to the next environment; blank lines between them are empty lines of it, so
 * the space between lyrics is kept, and blank lines around it are not. Lines
 * starting with `#` are dropped. Directives it does not know are kept in
 * `meta.extra`.
 *
 * Chords are kept as written. For a song written with H, pass the result
 * through `importNotation`.
 */
export function parseChordPro(text: string, options: ParseOptions = {}): Song {
  const song: Song = { title: options.titleFallback ?? '', meta: {}, sections: [] };
  const extra = (name: string, value: string) => {
    song.meta.extra ??= [];
    song.meta.extra.push([name, value]);
  };
  // The section of an open environment, and the one for lines outside any.
  let environment: SongSection | null = null;
  let implicit: SongSection | null = null;
  // Blank lines seen outside an environment since the last line there. They
  // are empty lines of the section if another line follows them, and only
  // the space around the section if a directive or the end does.
  let gap = 0;

  const addLine = (line: SongLine) => {
    if (environment) {
      environment.lines.push(line);
      return;
    }
    if (!implicit) {
      implicit = { kind: 'other', lines: [] };
      song.sections.push(implicit);
    } else {
      for (; gap > 0; gap--) implicit.lines.push([]);
    }
    gap = 0;
    implicit.lines.push(line);
  };
  const open = (kind: SectionKind, label: string) => {
    implicit = null;
    gap = 0;
    environment = { kind, lines: [], ...(label ? { label } : {}) };
    song.sections.push(environment);
  };

  for (const line of text.split(/\r?\n/)) {
    if (line.trimStart().startsWith('#')) continue;
    const directive = DIRECTIVE.exec(line);
    if (directive) {
      const name = (directive[1] ?? '').toLowerCase();
      const value = directive[2] ?? '';
      if (name === 'title' || name === 't') {
        song.title = value;
      } else if (name === 'comment' || name === 'c') {
        addLine([{ chord: '*' + value, text: '' }]);
      } else if (name === 'meta') {
        const pair = /^(\S+)\s*(.*)$/.exec(value);
        const metaName = pair?.[1] ?? '';
        const metaValue = pair?.[2] ?? '';
        if (pair && !setMeta(song.meta, metaName.toLowerCase(), metaValue)) {
          if (metaName === 'title') song.title = metaValue;
          else extra(metaName, metaValue);
        }
      } else if (name.startsWith('start_of_') || START_SHORT.has(name)) {
        const kind = START_SHORT.get(name) ?? ENVIRONMENT.get(name.slice('start_of_'.length));
        if (kind) open(kind, value);
        else extra(name, value);
      } else if (name.startsWith('end_of_') || END_SHORT.has(name)) {
        if (END_SHORT.has(name) || ENVIRONMENT.has(name.slice('end_of_'.length)))
          environment = null;
        else extra(name, value);
      } else if (name === 'chorus') {
        implicit = null;
        gap = 0;
        environment = null;
        song.sections.push({ kind: 'chorus', lines: [], ...(value ? { label: value } : {}) });
      } else if (!setMeta(song.meta, name, value)) {
        extra(name, value);
      }
      continue;
    }
    if ((environment as SongSection | null)?.kind === 'tab') {
      addLine(line === '' ? [] : [{ text: line }]);
      continue;
    }
    if (line.trim() === '') {
      if (environment) addLine([]);
      else gap++;
      continue;
    }
    addLine(parseLyricLine(line));
  }
  return song;
}

/** Whether every word of a line is a chord, as in the line above a lyric line. */
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  return (
    tokens.length > 0 &&
    tokens.every((token) => parseChord(token, 'mixed') !== null || /^N\.?C\.?$/i.test(token))
  );
}

function chordLineSegments(chordLine: string, lyric: string): Segment[] {
  const marks: { column: number; chord: string }[] = [];
  for (const match of chordLine.matchAll(/\S+/g)) {
    marks.push({ column: match.index ?? 0, chord: match[0] });
  }
  const segments: Segment[] = [];
  const first = marks[0];
  if (first && first.column > 0 && lyric.slice(0, first.column).trim() !== '') {
    segments.push({ text: lyric.slice(0, first.column) });
  }
  marks.forEach((mark, index) => {
    const end = marks[index + 1]?.column ?? Math.max(lyric.length, mark.column);
    segments.push({ chord: mark.chord, text: lyric.slice(mark.column, end) });
  });
  return segments;
}

/** A section label of chords over lyrics. Not exported from the entries. */
export const SECTION_LABEL =
  /^\s*\[?\s*((?:vers|verse|refreng|chorus|bro|bridge)\s*\d*)\s*\]?:?\s*$/i;

/**
 * Reads a song written as chords over lyrics: a line of chords, then the line
 * of text they belong to, paired by column. A chord line with no text below it
 * gives chords alone. A blank line ends a section, and a line such as
 * `Verse 1`, `[Chorus]` or `Bridge:` (or `Vers`, `Refreng`, `Bro`) starts a
 * labelled one.
 *
 * This is a heuristic: a lyric line made only of words that look like chords
 * is taken as a chord line. Chords are kept as written; pass the result
 * through `importNotation`.
 */
export function parseChordsOverLyrics(text: string, options: ParseOptions = {}): Song {
  const song: Song = { title: options.titleFallback ?? '', meta: {}, sections: [] };
  const lines = text.split(/\r?\n/);
  let current: SongSection | null = null;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      current = null;
      continue;
    }
    const labelMatch = SECTION_LABEL.exec(line);
    if (labelMatch && !isChordLine(line)) {
      const label = labelMatch[1] ?? '';
      const kind: SectionKind = /^(refreng|chorus)/i.test(label)
        ? 'chorus'
        : /^(bro|bridge)/i.test(label)
          ? 'bridge'
          : 'verse';
      current = { kind, label: label.charAt(0).toUpperCase() + label.slice(1), lines: [] };
      song.sections.push(current);
      continue;
    }
    if (!current) {
      current = { kind: 'other', lines: [] };
      song.sections.push(current);
    }
    if (isChordLine(line)) {
      const next = lines[index + 1];
      if (
        next !== undefined &&
        next.trim() !== '' &&
        !isChordLine(next) &&
        !SECTION_LABEL.test(next)
      ) {
        current.lines.push(chordLineSegments(line, next));
        index++;
      } else {
        current.lines.push(chordLineSegments(line, ''));
      }
    } else {
      current.lines.push([{ text: line }]);
    }
  }
  return song;
}

/**
 * Writes a song as ChordPro. Reading the result with {@link parseChordPro} and
 * writing it again gives the same text. Unknown directives from `meta.extra`
 * are written at the top.
 */
export function formatChordPro(song: Song): string {
  const out: string[] = [];
  const directive = (name: string, value?: string | number) =>
    out.push(value === undefined || value === '' ? `{${name}}` : `{${name}: ${value}}`);
  if (song.title) directive('title', song.title);
  const meta = song.meta;
  if (meta.subtitle) directive('subtitle', meta.subtitle);
  if (meta.artist) directive('artist', meta.artist);
  if (meta.key) directive('key', meta.key);
  if (meta.capo !== undefined) directive('capo', meta.capo);
  if (meta.tempo !== undefined) directive('tempo', meta.tempo);
  if (meta.time) directive('time', meta.time);
  for (const [name, value] of meta.extra ?? []) directive(name, value);
  const header = out.length;
  song.sections.forEach((section, index) => {
    if (index > 0 || header > 0) out.push('');
    const lines = () => {
      for (const line of section.lines) {
        const only = line.length === 1 ? line[0] : undefined;
        if (section.kind === 'tab') {
          out.push(line.map((segment) => segment.text).join(''));
        } else if (only?.chord?.startsWith('*') && only.text === '') {
          // A line that is one annotation is a comment, in or out of an environment.
          directive('comment', only.chord.slice(1));
        } else {
          out.push(formatLyricLine(line));
        }
      }
    };
    if (section.kind === 'other') {
      lines();
      return;
    }
    if (section.kind === 'chorus' && section.lines.length === 0) {
      directive('chorus', section.label);
      return;
    }
    directive(`start_of_${section.kind}`, section.label);
    lines();
    directive(`end_of_${section.kind}`);
  });
  return out.join('\n') + '\n';
}
