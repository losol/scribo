import { songOf, stateOfSong } from '@eventuras/scribo-chords';
import { emptyDocument, importJSON } from '@eventuras/scribo-core';
import { exportMarkdown } from '@eventuras/scribo-core/markdown';
import {
  formatChordPro,
  isChordLine,
  type Notation,
  parseChord,
  parseChordPro,
  parseChordsOverLyrics,
  readChordPro,
  readSong,
  type Song,
  shownKey,
  toStoredKey,
} from '@eventuras/scribo-music-core/song';
import type { SerializedEditorState } from 'lexical';

import { headlessNoteEditor } from '../editor/note-extension';
import type { OfficeDocument, OfficeExport } from '../store';

/** The body of a new, empty note: one empty paragraph. */
export function emptyNoteBody(): SerializedEditorState {
  return emptyDocument();
}

/** The body of a new song: one empty verse under the given heading. */
export function emptySongBody(title: string, verseLabel: string): SerializedEditorState {
  return stateOfSong({
    title,
    meta: {},
    sections: [{ kind: 'verse', label: verseLabel, lines: [[]] }],
  });
}

/**
 * The song of a document, or null when its body holds none.
 *
 * A song has two places for its title: the document's envelope and the song
 * node. The envelope's wins, here, so the list, the reader and an export
 * agree whatever the node says.
 */
export function songOfDocument(document: Pick<OfficeDocument, 'title' | 'body'>): Song | null {
  // `songOf` takes nothing about the JSON on trust: a body that is no song gives null, never a throw.
  const song = songOf(document.body);
  return song ? { ...song, title: document.title } : null;
}

/** A note as Markdown, with its title as the first heading. */
export function noteMarkdown(document: Pick<OfficeDocument, 'title' | 'body'>): string {
  const editor = headlessNoteEditor();
  importJSON(editor, document.body);
  const body = exportMarkdown(editor).trim();
  return `# ${document.title}\n${body ? `\n${body}\n` : ''}`;
}

/** A song as ChordPro, as stored: no transposition, no capo, English chord names. */
export function songChordPro(document: Pick<OfficeDocument, 'title' | 'body'>): string {
  const song = songOfDocument(document);
  return song ? formatChordPro(song) : '';
}

/**
 * A key as typed, as it is stored: in English names, like the chords, so
 * that B means the same in the key and in the lines under it. What is typed
 * is read in the notation the song is shown in, as a typed chord is: where H
 * is shown, a typed B is B flat. Empty for no key; null when the text is not
 * a key (`Hm7`, `G/B`, a word), which is then not stored.
 */
export function storedSongKey(typed: string, notation: Notation): string | null {
  const text = typed.trim();
  if (!text) return '';
  return toStoredKey(text.charAt(0).toUpperCase() + text.slice(1), notation);
}

/** A stored key in the notation the song is shown in, at the pitch it is stored. */
export function shownSongKey(key: string, notation: Notation): string {
  return shownKey(key, { transpose: 0, capo: 0, notation });
}

export type ChordProImport =
  | { ok: true; title: string; body: SerializedEditorState; notation: Notation | null }
  /** The text holds no song lines. */
  | { ok: false; reason: 'empty' }
  /**
   * The song has a bare B, as a chord or as its key, and neither H nor Bb, so
   * the file does not say whether B is B natural or B flat. Ask, and import
   * again with the answer.
   */
  | { ok: false; reason: 'ambiguous-b' };

/**
 * Reads ChordPro into a new song body, with the chords package's own reader:
 * it tells the notation from the chords and the key, and gives the song in
 * the English names it is stored in, so a file written with H is converted
 * on the way in.
 */
export function importChordPro(
  text: string,
  fallbackTitle: string,
  notation?: Notation
): ChordProImport {
  const read = readChordPro(text, notation ? { notation } : {});
  if ('empty' in read) return { ok: false, reason: 'empty' };
  if ('ambiguous' in read) return { ok: false, reason: 'ambiguous-b' };
  const title = read.song.title.trim() || fallbackTitle;
  return { ok: true, title, body: stateOfSong({ ...read.song, title }), notation: read.notation };
}

/** The body of a song, as the editor stores it. */
export function songBody(song: Song): SerializedEditorState {
  return stateOfSong(song);
}

/** How a pasted song was written. */
export type PastedForm = 'chordpro' | 'chords-over-lyrics';

export type PastedSong =
  | {
      ok: true;
      form: PastedForm;
      title: string;
      /** The song as it is stored: chords and key in English names. */
      song: Song;
      /** The notation it was read in; null for a song with neither B nor H. */
      notation: Notation | null;
    }
  /** Nothing but white space: nothing to say yet. */
  | { ok: false; reason: 'blank' }
  /** Text, but no song in it: no chords and no ChordPro (prose), or ChordPro with no lines. */
  | { ok: false; reason: 'no-song' }
  /**
   * A bare B and neither H nor Bb, as with a file: ask, and read again with
   * the answer. `preview` is the song read with B as written, to show meanwhile.
   */
  | { ok: false; reason: 'ambiguous-b'; form: PastedForm; title: string; preview: Song };

/** A line that is only a ChordPro directive, such as `{title: Ferga}`. */
const DIRECTIVE = /^\s*\{[^{}\n]+\}\s*$/m;
/** Anything in square brackets on one line. */
const BRACKETED = /\[([^\]\n]+)\]/g;

/**
 * Whether text is written as ChordPro: it has a directive line, or a chord
 * or an annotation (`[*Slowly]`) in brackets. A bracketed word that is no
 * chord, as `[Chorus]` over a section of chords over lyrics, does not count.
 */
function isChordProText(text: string): boolean {
  if (DIRECTIVE.test(text)) return true;
  for (const [, inside = ''] of text.matchAll(BRACKETED)) {
    if (inside.startsWith('*') || parseChord(inside.trim())) return true;
  }
  return false;
}

/**
 * Reads a song pasted as text, for the paste dialog: both its preview and
 * whether it can be made. ChordPro is read as a file is (`readChordPro`, which
 * does not know chords over lyrics); text with no ChordPro in it, but with a
 * line of chords, as chords over lyrics (`parseChordsOverLyrics`). Text with
 * neither, such as prose, is no song. Either way the notation is told from
 * the chords and the key, and a bare B is asked about.
 */
export function readPastedSong(
  text: string,
  fallbackTitle: string,
  notation?: Notation
): PastedSong {
  if (!text.trim()) return { ok: false, reason: 'blank' };
  let form: PastedForm;
  let parsed: Song;
  if (isChordProText(text)) {
    form = 'chordpro';
    parsed = parseChordPro(text);
  } else if (text.split(/\r?\n/).some((line) => line.trim() && isChordLine(line))) {
    form = 'chords-over-lyrics';
    parsed = parseChordsOverLyrics(text);
  } else {
    return { ok: false, reason: 'no-song' };
  }
  const title = parsed.title.trim() || fallbackTitle;
  const read = readSong(parsed, notation ? { notation } : {});
  if ('empty' in read) return { ok: false, reason: 'no-song' };
  if ('ambiguous' in read) {
    const asWritten = readSong(parsed, { notation: 'english' });
    const preview = 'song' in asWritten ? asWritten.song : parsed;
    return { ok: false, reason: 'ambiguous-b', form, title, preview: { ...preview, title } };
  }
  return { ok: true, form, title, song: { ...read.song, title }, notation: read.notation };
}

const PLAIN_LETTERS: Record<string, string> = {
  æ: 'ae',
  ø: 'o',
  å: 'a',
  Æ: 'Ae',
  Ø: 'O',
  Å: 'A',
  ß: 'ss',
};

/**
 * A file name that is safe everywhere, from a title: plain letters, digits
 * and hyphens. Browsers and file systems do not agree on anything else.
 */
export function fileName(title: string, extension: string): string {
  const stem = title
    .replace(/[æøåÆØÅß]/g, (letter) => PLAIN_LETTERS[letter] ?? letter)
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${stem || 'loskontoret'}.${extension}`;
}

/** Everything as one JSON file, readable by a person. */
export function exportJson(everything: OfficeExport): string {
  return `${JSON.stringify(everything, null, 2)}\n`;
}
