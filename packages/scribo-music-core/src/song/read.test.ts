import { describe, expect, it } from 'vitest';
import {
  bareBPlaces,
  chordSymbols,
  detectNotation,
  detectSongNotation,
  hasBareB,
  isEmptySong,
  parseChordPro,
  parseChordsOverLyrics,
  readChordPro,
  readSong,
} from './index.js';

describe('a bare B in the key', () => {
  it('is seen, with no B among the chords', () => {
    const song = parseChordPro('{key: B}\n[Gm]Low tide [F]tonight\n');
    expect(hasBareB(song)).toBe(true);
    expect(bareBPlaces(song)).toEqual(['key']);
  });

  it('is seen in a minor key and one written with -dur', () => {
    expect(bareBPlaces(parseChordPro('{key: Bm}\n[G]a\n'))).toEqual(['key']);
    expect(bareBPlaces(parseChordPro('{key: B-dur}\n[G]a\n'))).toEqual(['key']);
    expect(bareBPlaces(parseChordPro('{key: Bb}\n[G]a\n'))).toEqual([]);
    expect(bareBPlaces(parseChordPro('{key: H}\n[G]a\n'))).toEqual([]);
  });

  it('says where the B is', () => {
    expect(bareBPlaces(parseChordPro('{key: G}\n[G]a [B7]b\n'))).toEqual(['chords']);
    expect(bareBPlaces(parseChordPro('{key: Bm}\n[Bm]a [G/B]b\n'))).toEqual(['chords', 'key']);
    expect(bareBPlaces(parseChordPro('[G]a [D]b\n'))).toEqual([]);
  });

  it('still reads a song given without its facts', () => {
    expect(hasBareB({ sections: parseChordPro('[B]a\n').sections })).toBe(true);
    expect(hasBareB({ sections: [] })).toBe(false);
  });
});

describe('detectSongNotation', () => {
  it('takes the key into account', () => {
    expect(detectSongNotation(parseChordPro('{key: H}\n[G]a [B]b\n'))).toBe('nordic');
    expect(detectSongNotation(parseChordPro('{key: H-moll}\n[G]a\n'))).toBe('nordic');
    expect(detectSongNotation(parseChordPro('{key: Bb}\n[G]a [B]b\n'))).toBe('english');
    expect(detectSongNotation(parseChordPro('{key: B}\n[G]a\n'))).toBeNull();
  });
});

describe('isEmptySong', () => {
  it('is true for a song without a line of text or chords', () => {
    expect(isEmptySong(parseChordPro(''))).toBe(true);
    expect(isEmptySong(parseChordPro('{title: Low tide}\n{key: G}\n\n'))).toBe(true);
    expect(isEmptySong(parseChordPro('{start_of_verse}\n\n{end_of_verse}\n{chorus}\n'))).toBe(true);
    expect(isEmptySong(parseChordPro('words\n'))).toBe(false);
    expect(isEmptySong(parseChordPro('[G]\n'))).toBe(false);
    expect(isEmptySong(parseChordPro('{comment: Slowly}\n'))).toBe(false);
  });
});

describe('readChordPro', () => {
  it('gives the song in stored names when the file tells its notation', () => {
    const result = readChordPro('{title: Low tide}\n{key: Hm}\n[Hm]Nets [B7]dry [E/H]slow\n');
    if (!('song' in result)) throw new Error('expected a song');
    expect(result.notation).toBe('nordic');
    expect(result.song.title).toBe('Low tide');
    expect(result.song.meta.key).toBe('Bm');
    expect(chordSymbols(result.song)).toEqual(['Bm', 'Bb7', 'E/B']);
  });

  it('reads a file with a Bb as English', () => {
    const result = readChordPro('{key: B}\n[B]Nets [Bb]dry\n');
    if (!('song' in result)) throw new Error('expected a song');
    expect(result.notation).toBe('english');
    expect(result.song.meta.key).toBe('B');
    expect(chordSymbols(result.song)).toEqual(['B', 'Bb']);
  });

  it('gives a song without a B as it is, and says the notation was not told', () => {
    const result = readChordPro('{key: G}\n[G]Nets [D]dry\n');
    expect(result).toEqual({ song: parseChordPro('{key: G}\n[G]Nets [D]dry\n'), notation: null });
  });

  it('asks when a bare B stands in the key alone', () => {
    // Nordic, with the key of B flat: nothing but the key has a B.
    const text = '{key: B}\n[Gm]Low tide [F]tonight\n';
    expect(readChordPro(text)).toEqual({ ambiguous: 'B', where: ['key'] });
  });

  it('asks when a bare B stands among the chords', () => {
    expect(readChordPro('[G]a [B7]b\n')).toEqual({ ambiguous: 'B', where: ['chords'] });
    expect(readChordPro('{key: Bm}\n[Bm]a\n')).toEqual({
      ambiguous: 'B',
      where: ['chords', 'key'],
    });
  });

  it('reads the song in the notation the app answers with', () => {
    const text = '{key: B}\n[Gm]Low tide [F]tonight [B]now\n';
    const nordic = readChordPro(text, { notation: 'nordic' });
    const english = readChordPro(text, { notation: 'english' });
    if (!('song' in nordic) || !('song' in english)) throw new Error('expected songs');
    expect(nordic.notation).toBe('nordic');
    expect(nordic.song.meta.key).toBe('Bb');
    expect(chordSymbols(nordic.song)).toEqual(['Gm', 'F', 'Bb']);
    expect(english.song.meta.key).toBe('B');
    expect(chordSymbols(english.song)).toEqual(['Gm', 'F', 'B']);
  });

  it('says so when the file holds no song', () => {
    expect(readChordPro('')).toEqual({ empty: true });
    expect(readChordPro('{title: Low tide}\n{key: B}\n')).toEqual({ empty: true });
    expect(readChordPro('{title: Low tide}\n', { notation: 'nordic' })).toEqual({ empty: true });
  });

  it('takes a title for a file that names none', () => {
    const result = readChordPro('[G]a\n', { titleFallback: 'Untitled' });
    expect('song' in result && result.song.title).toBe('Untitled');
  });
});

describe('readSong', () => {
  it('does the same for a song parsed another way', () => {
    const parsed = parseChordsOverLyrics('Hm     E\nNets dry slow\n');
    const result = readSong(parsed);
    if (!('song' in result)) throw new Error('expected a song');
    expect(result.notation).toBe('nordic');
    expect(chordSymbols(result.song)).toEqual(['Bm', 'E']);
    expect(readSong(parseChordsOverLyrics('B   E\nNets dry\n'))).toEqual({
      ambiguous: 'B',
      where: ['chords'],
    });
    expect(readSong(parseChordsOverLyrics(''))).toEqual({ empty: true });
  });
});

describe('a key that is no key', () => {
  it('does not tell the notation', () => {
    expect(detectSongNotation(parseChordPro('{key: Hello}\n[B]words\n'))).toBeNull();
    expect(bareBPlaces(parseChordPro('{key: Blue}\n[G]words\n'))).toEqual([]);
    expect(readChordPro('{key: Hello}\n[B]words\n')).toEqual({
      ambiguous: 'B',
      where: ['chords'],
    });
  });

  it('is kept as it was written', () => {
    const result = readChordPro('{key: Hello}\n[G]words\n');
    expect('song' in result && result.song.meta.key).toBe('Hello');
    expect('song' in result && result.notation).toBeNull();
  });
});

describe('flats and sharps written with their own signs', () => {
  it('tell the notation like b and #', () => {
    expect(detectNotation(['B♭', 'B'])).toBe('english');
    expect(detectNotation(['G/B♭'])).toBe('english');
    const result = readChordPro('{key: B♭}\n[B]words\n');
    if (!('song' in result)) throw new Error('expected a song');
    expect(result.notation).toBe('english');
    expect(result.song.meta.key).toBe('Bb');
    expect(chordSymbols(result.song)).toEqual(['B']);
    expect(readChordPro('[B♭7]a [B]b\n')).toMatchObject({ notation: 'english' });
  });
});

describe('a song of blank lines', () => {
  it('is empty', () => {
    expect(isEmptySong({ sections: [{ kind: 'verse', lines: [[{ text: '' }]] }] })).toBe(true);
    expect(isEmptySong({ sections: [{ kind: 'verse', lines: [[{ text: '  \t' }]] }] })).toBe(true);
    expect(
      isEmptySong({ sections: [{ kind: 'verse', lines: [[{ chord: '', text: ' ' }]] }] })
    ).toBe(true);
    expect(
      isEmptySong({ sections: [{ kind: 'verse', lines: [[{ chord: 'G', text: '' }]] }] })
    ).toBe(false);
    expect(readChordPro('{start_of_tab}\n   \n{end_of_tab}\n')).toEqual({ empty: true });
    expect(readChordPro('{title: Low tide}\n   \n \t \n')).toEqual({ empty: true });
    expect(
      readSong({ title: '', meta: {}, sections: [{ kind: 'other', lines: [[{ text: '' }]] }] })
    ).toEqual({ empty: true });
  });
});

describe('a comment without words', () => {
  it('is no content', () => {
    expect(readChordPro('{title: Low tide}\n{comment: }\n{c}\n')).toEqual({ empty: true });
    expect(
      isEmptySong({ sections: [{ kind: 'other', lines: [[{ chord: '* ', text: '' }]] }] })
    ).toBe(true);
    expect(isEmptySong(parseChordPro('{comment: Slowly}\n'))).toBe(false);
    expect(isEmptySong(parseChordPro('[*Slowly]\n'))).toBe(false);
  });
});

describe('a B with a sharp', () => {
  it('is as ambiguous as a bare B: C in English names, B natural in Nordic', () => {
    expect(bareBPlaces(parseChordPro('{key: B#}\n[G]words\n'))).toEqual(['key']);
    expect(bareBPlaces(parseChordPro('{key: G}\n[B♯m]a [G/B#]b\n'))).toEqual(['chords']);
    expect(readChordPro('{key: B#}\n[G]words\n')).toEqual({ ambiguous: 'B', where: ['key'] });
    expect(readChordPro('[G/B#]words\n')).toEqual({ ambiguous: 'B', where: ['chords'] });
  });

  it('is read by the notation the song tells, or the one given', () => {
    const nordic = readChordPro('[B#]a [H7]b\n');
    const english = readChordPro('[B#]a [Bb]b\n');
    const answered = readChordPro('{key: B#}\n[G]a\n', { notation: 'nordic' });
    if (!('song' in nordic) || !('song' in english) || !('song' in answered)) {
      throw new Error('expected songs');
    }
    expect(chordSymbols(nordic.song)).toEqual(['B', 'B7']);
    expect(chordSymbols(english.song)).toEqual(['B#', 'Bb']);
    expect(answered.song.meta.key).toBe('B');
  });
});
