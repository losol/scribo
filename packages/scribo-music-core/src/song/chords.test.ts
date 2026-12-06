import { describe, expect, it } from 'vitest';
import {
  chordSymbols,
  detectNotation,
  diatonicChords,
  hasBareB,
  importNotation,
  isKey,
  keyChord,
  parseChord,
  parseChordPro,
  preferFlatsFor,
  shownChord,
  shownKey,
  storedChordFromShown,
  toStoredChord,
  toStoredKey,
  transposeChord,
  transposeKey,
  transposeSong,
  viewSong,
} from './index.js';

const sharp = { preferFlats: false };
const flat = { preferFlats: true };

describe('parseChord', () => {
  it('reads roots, the quality as written and the bass', () => {
    expect(parseChord('Am7')).toMatchObject({ root: 9, quality: 'm7' });
    expect(parseChord('C/E')).toMatchObject({ root: 0, quality: '', bass: 4 });
    expect(parseChord('Em7b5')).toMatchObject({ root: 4, quality: 'm7b5' });
    expect(parseChord('F#sus4')).toMatchObject({ root: 6, quality: 'sus4', rootName: 'F#' });
    expect(parseChord('Dbmaj7')).toMatchObject({ root: 1, quality: 'maj7' });
  });

  it('rejects things that are not chords', () => {
    for (const text of ['N.C.', 'Hello', '*Rolig', '', 'Am/', 'Zm', 'Bad']) {
      expect(parseChord(text), text).toBeNull();
    }
  });
});

describe('transposeChord', () => {
  it('moves Am to Bm with +2', () => {
    expect(transposeChord('Am', 2, sharp)).toBe('Bm');
  });

  it('spells F# or Gb as asked', () => {
    expect(transposeChord('F', 1, sharp)).toBe('F#');
    expect(transposeChord('F', 1, flat)).toBe('Gb');
  });

  it('moves the bass too', () => {
    expect(transposeChord('C/E', 2, sharp)).toBe('D/F#');
    expect(transposeChord('C/E', 2, flat)).toBe('D/Gb');
  });

  it('leaves annotations and text that is no chord alone', () => {
    expect(transposeChord('*Rolig', 5, sharp)).toBe('*Rolig');
    expect(transposeChord('N.C.', 5, sharp)).toBe('N.C.');
  });

  it('is the identity for 12 semitones either way', () => {
    for (const chord of ['Am7', 'C/E', 'F#m', 'Bb', 'Dsus4']) {
      const spelling = chord.includes('b') ? flat : sharp;
      expect(transposeChord(chord, 12, spelling)).toBe(chord);
      expect(transposeChord(chord, -12, spelling)).toBe(chord);
    }
  });
});

describe('spelling follows the key', () => {
  it('uses flats in flat keys, major and minor', () => {
    for (const key of ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']) {
      expect(preferFlatsFor(key), key).toBe(true);
    }
    for (const key of ['G', 'D', 'A', 'E', 'Am', 'Em', 'F#m', 'C']) {
      expect(preferFlatsFor(key), key).toBe(false);
    }
  });

  it('uses the key the song is moved to', () => {
    expect(preferFlatsFor('G', 3)).toBe(true); // Bb
    expect(preferFlatsFor('G', 4)).toBe(false); // B
  });

  it('uses flats without a key only when the song has more flats than sharps', () => {
    expect(preferFlatsFor(parseChordPro('[Bb]a [Eb]b [F#]c'))).toBe(true);
    expect(preferFlatsFor(parseChordPro('[Bb]a [F#]b [C#]c'))).toBe(false);
  });
});

describe('notation', () => {
  it('reads English B as natural and Bb as flat, and accepts a typed H', () => {
    expect(toStoredChord('B', 'english')).toBe('B');
    expect(toStoredChord('Bb', 'english')).toBe('Bb');
    expect(toStoredChord('Hm', 'english')).toBe('Bm');
  });

  it('stores Nordic Hm7 as Bm7 and B7 as Bb7', () => {
    expect(toStoredChord('Hm7', 'nordic')).toBe('Bm7');
    expect(toStoredChord('B7', 'nordic')).toBe('Bb7');
    expect(toStoredChord('Bb7', 'nordic')).toBe('Bb7');
    expect(toStoredChord('Hm7/F#', 'mixed')).toBe('Bm7/F#');
    // In the mixed notation a typed bare B is B flat.
    expect(toStoredChord('B', 'mixed')).toBe('Bb');
  });

  it('shows H, B and Bb by the setting while the stored chord stays English', () => {
    const view = { transpose: 0, capo: 0, preferFlats: false };
    expect(shownChord('B7', { ...view, notation: 'nordic' })).toBe('H7');
    expect(shownChord('Bb7', { ...view, notation: 'nordic', preferFlats: true })).toBe('B7');
    expect(shownChord('Bb7', { ...view, notation: 'mixed', preferFlats: true })).toBe('Bb7');
    expect(shownChord('B7', { ...view, notation: 'mixed' })).toBe('H7');
    expect(shownChord('B7', { ...view, notation: 'english' })).toBe('B7');
    expect(shownChord('Bb7', { ...view, notation: 'english', preferFlats: true })).toBe('Bb7');
    expect(shownChord('E/B', { ...view, notation: 'nordic' })).toBe('E/H');
  });

  it('guesses the notation from the chords', () => {
    expect(detectNotation(['C', 'Hm', 'G'])).toBe('nordic');
    expect(detectNotation(['C', 'Bb', 'G'])).toBe('english');
    expect(detectNotation(['C', 'G', 'Am'])).toBeNull();
    expect(detectNotation(['*Rolig', 'C'])).toBeNull();
  });
});

describe('capo and the view', () => {
  it('shows G shapes for a song in A with a capo on the second fret', () => {
    const view = { transpose: 0, capo: 2, notation: 'english', preferFlats: false } as const;
    expect(shownChord('A', view)).toBe('G');
    expect(shownChord('E', view)).toBe('D');
    expect(shownChord('F#m', view)).toBe('Em');
  });

  it('applies the view without touching the stored song', () => {
    const song = parseChordPro('{key: A}\n[A]ei [E]lita [F#m]linje\n');
    const before = JSON.stringify(song);
    const shown = viewSong(song, { transpose: 0, capo: 2, notation: 'english' });

    expect(shown.sections[0]?.lines[0]?.map((segment) => segment.chord)).toEqual(['G', 'D', 'Em']);
    expect(shown.meta.key).toBe('G');
    expect(JSON.stringify(song)).toBe(before);
  });

  it('spells in flats when +3 from G lands in Bb', () => {
    const song = parseChordPro('{key: G}\n[G]a [D]b [Em]c [C]d\n');
    const shown = viewSong(song, { transpose: 3, capo: 0, notation: 'mixed' });

    expect(shown.meta.key).toBe('Bb');
    expect(shown.sections[0]?.lines[0]?.map((segment) => segment.chord)).toEqual([
      'Bb',
      'F',
      'Gm',
      'Eb',
    ]);
  });

  it('shows a key under the view', () => {
    expect(shownKey('G', { transpose: 3, capo: 2, notation: 'mixed' })).toBe('Ab');
    expect(shownKey('Bm', { transpose: 0, capo: 0, notation: 'nordic' })).toBe('Hm');
    expect(shownKey('uklar', { transpose: 2, capo: 0, notation: 'mixed' })).toBe('uklar');
  });

  it('transposes the stored song: the key and the chords move, annotations stay', () => {
    const song = parseChordPro('{key: Am}\n[*Rolig][Am]a [F]b [C/E]c\n');
    const up = transposeSong(song, 2);

    expect(up.meta.key).toBe('Bm');
    expect(up.sections[0]?.lines[0]?.map((segment) => segment.chord)).toEqual([
      '*Rolig',
      'Bm',
      'G',
      'D/F#',
    ]);
    expect(transposeSong(up, -2)).toEqual(song);
  });
});

describe('a chord typed under a view', () => {
  const view = { transpose: 0, capo: 0, notation: 'mixed' } as const;

  it('is stored as typed when the view has no shift', () => {
    expect(storedChordFromShown('Am', view, sharp)).toBe('Am');
    expect(storedChordFromShown('Hm7', view, sharp)).toBe('Bm7');
    expect(storedChordFromShown('hei', view, sharp)).toBeNull();
  });

  it('is stored with the shift of the view undone', () => {
    // Shown Em at +2 is the stored Dm.
    expect(storedChordFromShown('Em', { ...view, transpose: 2 }, sharp)).toBe('Dm');
    // With a capo on fret 2 the shown G shape is the stored A.
    expect(storedChordFromShown('G', { ...view, capo: 2 }, sharp)).toBe('A');
    expect(storedChordFromShown('*Rolig', { ...view, transpose: 2 }, sharp)).toBe('*Rolig');
  });

  it('gives back the chord that the view then shows', () => {
    for (const shift of [-3, 1, 2, 5]) {
      const shifted = { ...view, transpose: shift };
      const stored = storedChordFromShown('Am', shifted, sharp);
      expect(shownChord(stored ?? '', { ...shifted, preferFlats: false })).toBe('Am');
    }
  });
});

describe('diatonicChords', () => {
  it('lists the chords of a key, spelled for it', () => {
    const symbols = (key: string) => diatonicChords(key).map((chord) => chord.symbol);
    expect(symbols('G')).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(symbols('F')).toEqual(['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'Edim']);
    expect(symbols('Am')).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(diatonicChords('G').map((chord) => chord.numeral)).toEqual([
      'I',
      'ii',
      'iii',
      'IV',
      'V',
      'vi',
      'vii°',
    ]);
    expect(diatonicChords('nonsense')).toEqual([]);
  });
});

describe('importing a song written in another notation', () => {
  const nordic = parseChordPro('{key: Hm}\n[Hm]a [B7]b [E/H]c [*Rolig]d\n');

  it('reads H as B natural and B as B flat, the key included', () => {
    const song = importNotation(nordic, 'nordic');

    expect(chordSymbols(song)).toEqual(['Bm', 'Bb7', 'E/B', '*Rolig']);
    expect(song.meta.key).toBe('Bm');
  });

  it('finds the ambiguous case: a bare B', () => {
    expect(hasBareB(parseChordPro('[G]a [B7]b'))).toBe(true);
    // Bm has a bare B as its root.
    expect(hasBareB(parseChordPro('[G]a [Bb7]b [Bm]c'))).toBe(true);
    expect(hasBareB(parseChordPro('[G]a [Bb7]b'))).toBe(false);
  });
});

describe('a chord quality of many digits', () => {
  it('is refused at once, however long it is', () => {
    const started = performance.now();
    expect(parseChord(`A${'1'.repeat(60)}x`)).toBeNull();
    expect(parseChord(`A${'1'.repeat(5000)}x/`)).toBeNull();
    expect(performance.now() - started).toBeLessThan(500);
    // Digits are still a quality.
    expect(parseChord('C13')?.quality).toBe('13');
    expect(parseChord('G7sus4')?.quality).toBe('7sus4');
  });
});

describe('a key written with -dur', () => {
  it('is moved and shown like the key it names', () => {
    expect(isKey('G-dur')).toBe(true);
    expect(transposeKey('G-dur', 2)).toBe('A');
    expect(transposeKey('G-dur', 0)).toBe('G');
    expect(transposeKey('Eb-Dur', -1)).toBe('D');
    expect(shownKey('G-dur', { transpose: 2, capo: 0, notation: 'mixed' })).toBe('A');
    expect(shownKey('A-dur', { transpose: 2, capo: 0, notation: 'mixed' })).toBe('H');
    expect(diatonicChords(transposeKey('G-dur', 2))[0]?.symbol).toBe('A');
  });

  it('is moved with the song', () => {
    const song = { title: '', meta: { key: 'G-dur' }, sections: [] };
    expect(transposeSong(song, 2).meta.key).toBe('A');
    expect(viewSong(song, { transpose: 0, capo: 2, notation: 'english' }).meta.key).toBe('F');
  });
});

describe('importing a key written with -dur', () => {
  it('converts it like the chords', () => {
    const song = parseChordPro('{key: B-dur}\n[B]one [H7]two\n');
    const stored = importNotation(song, 'nordic');

    expect(stored.meta.key).toBe('Bb');
    expect(stored.sections[0]?.lines[0]?.map((segment) => segment.chord)).toEqual(['Bb', 'B7']);
    expect(importNotation(parseChordPro('{key: H-dur}\n'), 'mixed').meta.key).toBe('B');
    expect(importNotation(parseChordPro('{key: G-dur}\n'), 'english').meta.key).toBe('G');
  });
});

describe('what a key is', () => {
  it('is a root, major or minor', () => {
    for (const key of ['G', 'Am', 'Bb', 'F#m', 'H', 'Hm', 'Ebm', 'C♯', 'B♭m']) {
      expect(isKey(key), key).toBe(true);
    }
    for (const key of ['G-dur', 'A-moll', 'Am-moll', 'Eb-Dur', 'F#-moll', ' G ']) {
      expect(isKey(key), key).toBe(true);
    }
  });

  it('is not any chord', () => {
    for (const text of [
      'Bm7',
      'G/B',
      'G7',
      'Gmaj7',
      'Gsus4',
      'Gdim',
      'Am-dur',
      'G-',
      'G-durr',
      'Gm m',
      'g',
      '*Slowly',
      '',
      'Key',
    ]) {
      expect(isKey(text), text).toBe(false);
    }
  });

  it('leaves text that is no key alone', () => {
    const view = { transpose: 2, capo: 0, notation: 'mixed' as const };
    expect(transposeKey('Bm7', 2)).toBe('Bm7');
    expect(shownKey('G/B', view)).toBe('G/B');
    expect(diatonicChords('G7')).toEqual([]);
    // Without a key the chords decide the spelling.
    expect(preferFlatsFor('Dm7')).toBe(false);
  });
});

describe('keyChord', () => {
  it('is the key as the chord it names', () => {
    expect(keyChord('G')).toBe('G');
    expect(keyChord('G-dur')).toBe('G');
    expect(keyChord(' B-dur ')).toBe('B');
    expect(keyChord('A-moll')).toBe('Am');
    expect(keyChord('Am-moll')).toBe('Am');
    expect(keyChord('H-moll')).toBe('Hm');
    expect(keyChord('F#m')).toBe('F#m');
  });

  it('is null for text that is no key', () => {
    expect(keyChord('Bm7')).toBeNull();
    expect(keyChord('Am-dur')).toBeNull();
    expect(keyChord('')).toBeNull();
  });
});

describe('toStoredKey', () => {
  it('stores a typed key in English names, like a chord', () => {
    expect(toStoredKey('H', 'nordic')).toBe('B');
    expect(toStoredKey('Hm', 'mixed')).toBe('Bm');
    expect(toStoredKey('B', 'nordic')).toBe('Bb');
    expect(toStoredKey('B', 'mixed')).toBe('Bb');
    expect(toStoredKey('B', 'english')).toBe('B');
    expect(toStoredKey('B-dur', 'nordic')).toBe('Bb');
    expect(toStoredKey('H-moll', 'nordic')).toBe('Bm');
    expect(toStoredKey('A-moll', 'english')).toBe('Am');
    expect(toStoredKey(' F#m ', 'mixed')).toBe('F#m');
  });

  it('is null for text that is no key', () => {
    expect(toStoredKey('Bm7', 'nordic')).toBeNull();
    expect(toStoredKey('G/H', 'nordic')).toBeNull();
    expect(toStoredKey('', 'english')).toBeNull();
  });

  it('is undone by shownKey', () => {
    const view = { transpose: 0, capo: 0, notation: 'nordic' as const };
    for (const typed of ['H', 'Hm', 'B', 'Bm', 'G', 'F#m']) {
      expect(shownKey(toStoredKey(typed, 'nordic') ?? '', view)).toBe(typed);
    }
  });

  it('keeps a song keyed H and its B chord apart through an export and an import', () => {
    const key = toStoredKey('H', 'nordic') ?? '';
    const song = { ...parseChordPro('[B]one [E]two\n'), meta: { key } };
    expect(key).toBe('B');
    // Stored and exported in English names: nothing in it reads as Nordic.
    expect(detectNotation([...chordSymbols(song), key])).toBeNull();
    expect(importNotation(song, 'english')).toEqual(song);
  });
});

describe('importing a key', () => {
  it('reads a minor key written with -moll', () => {
    expect(importNotation(parseChordPro('{key: H-moll}\n'), 'nordic').meta.key).toBe('Bm');
    expect(importNotation(parseChordPro('{key: B-moll}\n'), 'nordic').meta.key).toBe('Bbm');
  });

  it('keeps text that is no key as it is', () => {
    expect(importNotation(parseChordPro('{key: Hm7}\n'), 'nordic').meta.key).toBe('Hm7');
  });
});
