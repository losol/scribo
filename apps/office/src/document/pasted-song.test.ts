import { songOf } from '@eventuras/scribo-chords';
import { readChordPro } from '@eventuras/scribo-music-core/song';
import { describe, expect, it } from 'vitest';

import { readPastedSong, songBody } from './bodies';

/** The chords of a song, line by line, as a string: `G D | Em C`. */
function chordsOf(song: { sections: { lines: { chord?: string }[][] }[] }): string {
  return song.sections
    .flatMap((section) => section.lines)
    .map((line) => line.flatMap((segment) => (segment.chord ? [segment.chord] : [])).join(' '))
    .filter(Boolean)
    .join(' | ');
}

/** The words of a song, line by line. */
function wordsOf(song: { sections: { lines: { text: string }[][] }[] }): string[] {
  return song.sections
    .flatMap((section) => section.lines)
    .map((line) => line.map((segment) => segment.text).join(''));
}

const CHORDPRO = [
  '{title: Ferga til Losvik}',
  '{key: G}',
  '{start_of_verse: Vers 1}',
  '[G]Ferga går fra [D]kaia klokka [G]ni',
  '[Em]måkene følger [C]henne ut på [D]fjorden',
  '{end_of_verse}',
].join('\n');

// Chords over lyrics, lined up by column, as from a songbook site or a text file.
const CHORDS_OVER_LYRICS = [
  'Vers 1',
  'G             D',
  'Ferga går fra kaia klokka ni',
  'Em            C',
  'måkene følger henne ut',
  '',
  'Refreng',
  'G       D      G',
  'Havna i Losvik sover',
].join('\n');

const PROSE =
  'Kjære naboer.\nVi har dugnad på kaia lørdag klokka ti. Ta med hansker og godt humør.\nHilsen styret i Losvik båtforening';

describe('readPastedSong', () => {
  it('reads ChordPro, with its title, sections and chords', () => {
    const read = readPastedSong(CHORDPRO, 'Sang uten tittel');
    expect(read).toMatchObject({
      ok: true,
      form: 'chordpro',
      title: 'Ferga til Losvik',
      notation: null,
    });
    if (!read.ok) return;
    expect(read.song.title).toBe('Ferga til Losvik');
    expect(read.song.meta.key).toBe('G');
    expect(read.song.sections[0]).toMatchObject({ kind: 'verse', label: 'Vers 1' });
    expect(chordsOf(read.song)).toBe('G D G | Em C D');
    // As a file is read: the same song as readChordPro gives.
    const asFile = readChordPro(CHORDPRO);
    expect('song' in asFile && asFile.song.sections).toEqual(read.song.sections);
  });

  it('reads chords over lyrics, pairing each chord with the word under it', () => {
    const read = readPastedSong(CHORDS_OVER_LYRICS, 'Sang uten tittel');
    expect(read).toMatchObject({ ok: true, form: 'chords-over-lyrics', title: 'Sang uten tittel' });
    if (!read.ok) return;
    expect(read.song.sections.map((section) => [section.kind, section.label])).toEqual([
      ['verse', 'Vers 1'],
      ['chorus', 'Refreng'],
    ]);
    expect(chordsOf(read.song)).toBe('G D | Em C | G D G');
    expect(wordsOf(read.song)).toEqual([
      'Ferga går fra kaia klokka ni',
      'måkene følger henne ut',
      'Havna i Losvik sover',
    ]);
    // The chord D stands over «kaia».
    expect(read.song.sections[0]?.lines[0]?.[1]).toMatchObject({ chord: 'D' });
    expect(read.song.sections[0]?.lines[0]?.[1]?.text.startsWith('kaia')).toBe(true);
  });

  it('takes [Refreng] over chords over lyrics as a heading, not as ChordPro', () => {
    const read = readPastedSong(CHORDS_OVER_LYRICS.replace('Refreng', '[Refreng]'), 'x');
    expect(read).toMatchObject({ ok: true, form: 'chords-over-lyrics' });
  });

  it('says nothing about empty text', () => {
    expect(readPastedSong('', 'x')).toEqual({ ok: false, reason: 'blank' });
    expect(readPastedSong('  \n\t\n', 'x')).toEqual({ ok: false, reason: 'blank' });
  });

  it('finds no song in prose', () => {
    expect(readPastedSong(PROSE, 'x')).toEqual({ ok: false, reason: 'no-song' });
  });

  it('finds no song in ChordPro with no lines', () => {
    expect(readPastedSong('{title: Bare en tittel}\n{key: G}\n', 'x')).toEqual({
      ok: false,
      reason: 'no-song',
    });
  });

  it('tells H from the chords, as a file is read, and stores English names', () => {
    const read = readPastedSong('H7          Em\nRegn over kaia', 'x');
    expect(read).toMatchObject({ ok: true, form: 'chords-over-lyrics', notation: 'nordic' });
    expect(read.ok && chordsOf(read.song)).toBe('B7 Em');
  });

  it('asks about a bare B, with a preview as written, and reads it with the answer', () => {
    const text = '{title: Måka}\n{key: B}\n[Gm]Måka sitter på [F]kaia';
    const asked = readPastedSong(text, 'x');
    expect(asked).toMatchObject({
      ok: false,
      reason: 'ambiguous-b',
      form: 'chordpro',
      title: 'Måka',
    });
    expect(asked.ok === false && asked.reason === 'ambiguous-b' && asked.preview.meta.key).toBe(
      'B'
    );
    const nordic = readPastedSong(text, 'x', 'nordic');
    expect(nordic).toMatchObject({ ok: true, notation: 'nordic' });
    expect(nordic.ok && nordic.song.meta.key).toBe('Bb');
    const english = readPastedSong(text, 'x', 'english');
    expect(english.ok && english.song.meta.key).toBe('B');
  });

  it('gives a song the editor stores, with the title it shows', () => {
    const read = readPastedSong(CHORDS_OVER_LYRICS, 'Fergevisa');
    if (!read.ok) throw new Error('not read');
    const stored = songOf(songBody(read.song));
    expect(stored?.title).toBe('Fergevisa');
    expect(stored && chordsOf(stored)).toBe('G D | Em C | G D G');
  });
});
