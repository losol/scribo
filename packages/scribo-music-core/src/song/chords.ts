import { LETTER_SEMITONES } from '../note-letters.js';
import type { Notation, Segment, Song, SongMeta, ViewSettings } from './types.js';

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
// H is the Nordic name of B natural.
const NATURAL: Record<string, number> = { ...LETTER_SEMITONES, H: 11 };

type Accidental = '' | '#' | 'b';

export interface ParsedChord {
  /** Pitch class 0..11, with C as 0. */
  root: number;
  accidental: Accidental;
  /** Everything between the root and an optional `/bass`, kept as written. */
  quality: string;
  /** Pitch class of the bass note of a slash chord. */
  bass?: number;
  /** The root in English names: `B`, `Bb`, `F#`. */
  rootName: string;
  bassName?: string;
}

// One digit at a time: `\d+` under the star would let a long run of digits be
// split in every possible way before a mismatch is found.
const QUALITY = /^(?:maj|min|dim|aug|sus|add|alt|omit|no|m|M|\+|-|°|ø|º|Δ|\d|[#b♯♭]|\(|\)|,|\.)*$/;

/** `n` as a pitch class, 0..11. */
export const mod12 = (n: number): number => ((n % 12) + 12) % 12;

interface Root {
  pitch: number;
  accidental: Accidental;
  name: string;
  length: number;
}

function parseRoot(text: string, notation: Notation): Root | null {
  const letter = text[0];
  if (!letter || !/[A-H]/.test(letter)) return null;
  const next = text[1];
  const accidental: Accidental =
    next === '#' || next === '♯' ? '#' : next === 'b' || next === '♭' ? 'b' : '';
  const length = accidental ? 2 : 1;
  if (letter === 'B' && notation !== 'english') {
    // Nordic: B is B flat, `Bb` is read as B flat too, and `B#` is B natural.
    return accidental === '#'
      ? { pitch: 11, accidental: '', name: 'B', length }
      : { pitch: 10, accidental: 'b', name: 'Bb', length };
  }
  // A typed H is B natural in every notation.
  const base = letter === 'H' ? 'B' : letter;
  const pitch = (NATURAL[letter] ?? 0) + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
  return { pitch: mod12(pitch), accidental, name: base + accidental, length };
}

/**
 * Reads a chord symbol written in `notation`. Null for anything that is not a
 * chord, annotations (`*Slowly`) included.
 */
export function parseChord(symbol: string, notation: Notation = 'english'): ParsedChord | null {
  const text = symbol.trim();
  if (!text || text.startsWith('*')) return null;
  const root = parseRoot(text, notation);
  if (!root) return null;
  const rest = text.slice(root.length);
  const slash = rest.indexOf('/');
  const quality = slash === -1 ? rest : rest.slice(0, slash);
  if (!QUALITY.test(quality)) return null;
  const chord: ParsedChord = {
    root: root.pitch,
    accidental: root.accidental,
    quality,
    rootName: root.name,
  };
  if (slash !== -1) {
    const bassText = rest.slice(slash + 1);
    const bass = parseRoot(bassText, notation);
    if (!bass || bass.length !== bassText.length) return null;
    chord.bass = bass.pitch;
    chord.bassName = bass.name;
  }
  return chord;
}

/** Whether a stored chord is an annotation: text shown where a chord would be. */
export const isAnnotation = (symbol: string): boolean => symbol.startsWith('*');

/** The text of an annotation, without its leading `*`. */
export const annotationText = (symbol: string): string => symbol.replace(/^\*/, '');

/**
 * A chord typed in `notation`, as it is stored: in English names. Null when
 * the text is not a chord. An annotation is returned as it is.
 */
export function toStoredChord(symbol: string, notation: Notation): string | null {
  if (isAnnotation(symbol)) return symbol;
  const chord = parseChord(symbol, notation);
  if (!chord) return null;
  return chord.rootName + chord.quality + (chord.bassName ? '/' + chord.bassName : '');
}

/**
 * Moves a chord in English names by `semitones`. Annotations and text that is
 * not a chord come back unchanged.
 */
export function transposeChord(
  symbol: string,
  semitones: number,
  options: { preferFlats: boolean }
): string {
  const chord = parseChord(symbol, 'english');
  if (!chord) return symbol;
  const names = options.preferFlats ? FLAT_NAMES : SHARP_NAMES;
  const root = names[mod12(chord.root + semitones)] ?? '';
  const bass = chord.bass === undefined ? '' : '/' + (names[mod12(chord.bass + semitones)] ?? '');
  return root + chord.quality + bass;
}

const FLAT_MAJOR = new Set([5, 10, 3, 8, 1, 6]); // F Bb Eb Ab Db Gb
const FLAT_MINOR = new Set([2, 7, 0, 5, 10, 3]); // Dm Gm Cm Fm Bbm Ebm

// A root, then `m` or nothing, then `-dur` or `-moll` or nothing.
const KEY = /^([A-H][#b♯♭]?)(m?)(?:-(dur|moll))?$/;

/**
 * A key as the chord it names, in the notation it was written in: `G` is
 * `G`, `G-dur`, as a major key may be written in Norwegian, is `G` too, and
 * `A-moll` is `Am`. Null when the text is no key.
 *
 * A key is a root and whether it is major or minor, and nothing more: `Bm7`
 * and `G/B` are chords and no keys.
 */
export function keyChord(key: string): string | null {
  const match = KEY.exec(key.trim().replace(/-(dur|moll)$/i, (suffix) => suffix.toLowerCase()));
  if (!match) return null;
  const [, root = '', minor = '', mode] = match;
  // `Am-dur` names no key.
  if (minor && mode === 'dur') return null;
  return root + (minor || mode === 'moll' ? 'm' : '');
}

/**
 * A key typed in `notation`, as it is stored: in English names, like the
 * chords, and without `-dur` or `-moll`. A typed `H` is stored as `B`, and a
 * `B` typed in Nordic notation as `Bb`. Null when the text is no key.
 *
 * {@link shownKey} is the other way: a stored key as it is shown.
 */
export function toStoredKey(typed: string, notation: Notation): string | null {
  const chord = keyChord(typed);
  return chord === null ? null : toStoredChord(chord, notation);
}

function keyInfo(key: string): { chord: string; pitch: number; minor: boolean } | null {
  const symbol = keyChord(key);
  const chord = symbol === null ? null : parseChord(symbol, 'english');
  if (!symbol || !chord) return null;
  return { chord: symbol, pitch: chord.root, minor: chord.quality === 'm' };
}

/**
 * Whether the text names a key: a root, major or minor, such as `G`, `Am`,
 * `Bb` or `G-dur`. A chord that is more than that, such as `Bm7` or `G/B`,
 * is no key.
 */
export const isKey = (key: string): boolean => keyInfo(key) !== null;

/** All chord symbols of a song, in order, annotations included. */
export function chordSymbols(song: Pick<Song, 'sections'>): string[] {
  return song.sections.flatMap((section) =>
    section.lines.flatMap((line) =>
      line.flatMap((segment) => (segment.chord ? [segment.chord] : []))
    )
  );
}

/** Whether stored chord symbols have more flats than sharps in their roots. */
export function hasMoreFlats(symbols: Iterable<string>): boolean {
  let flats = 0;
  let sharps = 0;
  for (const symbol of symbols) {
    const chord = parseChord(symbol, 'english');
    if (!chord) continue;
    if (chord.rootName.endsWith('b')) flats++;
    if (chord.rootName.endsWith('#')) sharps++;
  }
  return flats > sharps;
}

/**
 * Whether chords should be spelled with flats (Bb) and not sharps (A#), for a
 * key, a song's meta or a song. `shift` moves the key first, in semitones.
 * A song without a key is spelled with flats when its chords have more flats
 * than sharps.
 */
export function preferFlatsFor(subject: string | SongMeta | Song, shift = 0): boolean {
  let key: string | undefined;
  let song: Song | undefined;
  if (typeof subject === 'string') {
    key = subject;
  } else if ('sections' in subject) {
    song = subject;
    key = subject.meta.key;
  } else {
    key = subject.key;
  }
  if (key) {
    const info = keyInfo(key);
    if (info) return (info.minor ? FLAT_MINOR : FLAT_MAJOR).has(mod12(info.pitch + shift));
  }
  return song ? hasMoreFlats(chordSymbols(song)) : false;
}

/** The name of a root in `notation`, given its spelling in English names. */
function displayRoot(pitch: number, spelled: string, notation: Notation): string {
  if (notation === 'english') return spelled;
  if (pitch === 11) return 'H';
  if (pitch === 10) return notation === 'nordic' ? 'B' : 'Bb';
  return spelled;
}

/**
 * A stored chord as it is shown under view settings: moved by
 * `transpose − capo` semitones and named in the notation. Annotations and text
 * that is not a chord come back unchanged.
 */
export function shownChord(
  symbol: string,
  options: { transpose: number; capo: number; notation: Notation; preferFlats: boolean }
): string {
  const chord = parseChord(symbol, 'english');
  if (!chord) return symbol;
  const names = options.preferFlats ? FLAT_NAMES : SHARP_NAMES;
  const shift = options.transpose - options.capo;
  const root = mod12(chord.root + shift);
  let shown = displayRoot(root, names[root] ?? '', options.notation) + chord.quality;
  if (chord.bass !== undefined) {
    const bass = mod12(chord.bass + shift);
    shown += '/' + displayRoot(bass, names[bass] ?? '', options.notation);
  }
  return shown;
}

/**
 * A chord typed while the song is shown under view settings, as it is stored.
 * What is typed is read the way chords are shown: in the view's notation and
 * at the shown pitch, so the shift of the view is undone before storing. Null
 * when the text is not a chord.
 *
 * `preferFlats` is the spelling of the stored song, see {@link preferFlatsFor}.
 */
export function storedChordFromShown(
  typed: string,
  view: ViewSettings,
  options: { preferFlats: boolean }
): string | null {
  const stored = toStoredChord(typed, view.notation);
  if (stored === null) return null;
  const shift = view.transpose - view.capo;
  return shift === 0 || isAnnotation(stored) ? stored : transposeChord(stored, -shift, options);
}

/**
 * Guesses the notation chords were written in: `nordic` when one has an H,
 * `english` when one has a Bb, and null when neither tells.
 */
export function detectNotation(symbols: Iterable<string>): 'nordic' | 'english' | null {
  let sawBFlat = false;
  for (const symbol of symbols) {
    if (isAnnotation(symbol)) continue;
    if (/^H/.test(symbol) || /\/H/.test(symbol)) return 'nordic';
    // A flat is written `b` or `♭`.
    if (/^B[b♭]/.test(symbol) || /\/B[b♭]/.test(symbol)) sawBFlat = true;
  }
  return sawBFlat ? 'english' : null;
}

/** Moves a key by `semitones`, spelled for the key it becomes. */
export function transposeKey(key: string, semitones: number): string {
  const info = keyInfo(key);
  if (!info) return key;
  return transposeChord(info.chord, semitones, {
    preferFlats: preferFlatsFor(key, semitones),
  });
}

function mapChords(song: Song, change: (chord: string) => string): Song {
  return {
    ...song,
    sections: song.sections.map((section) => ({
      ...section,
      lines: section.lines.map((line) =>
        line.map(
          (segment): Segment =>
            segment.chord ? { ...segment, chord: change(segment.chord) } : segment
        )
      ),
    })),
  };
}

/**
 * Transposes the stored song: every chord and the key are moved. This is an
 * edit of the song, unlike the `transpose` view setting.
 */
export function transposeSong(song: Song, semitones: number): Song {
  const preferFlats = preferFlatsFor(song, semitones);
  const moved = mapChords(song, (chord) =>
    isAnnotation(chord) ? chord : transposeChord(chord, semitones, { preferFlats })
  );
  const meta = { ...song.meta };
  if (meta.key) meta.key = transposeKey(meta.key, semitones);
  return { ...moved, meta };
}

/**
 * The song as a reader shows it under view settings: chords and key moved by
 * `transpose − capo` and named in the notation. The stored song is untouched.
 */
export function viewSong(song: Song, view: ViewSettings): Song {
  const shift = view.transpose - view.capo;
  const preferFlats = preferFlatsFor(song, shift);
  const shown = mapChords(song, (chord) =>
    isAnnotation(chord) ? chord : shownChord(chord, { ...view, preferFlats })
  );
  const meta = { ...song.meta };
  if (meta.key) meta.key = shownKey(meta.key, view);
  return { ...shown, meta };
}

/** A stored key as it is shown under view settings. Text that is no key comes back unchanged. */
export function shownKey(key: string, view: ViewSettings): string {
  const info = keyInfo(key);
  if (!info) return key;
  const shift = view.transpose - view.capo;
  const preferFlats = preferFlatsFor(key, shift);
  return shownChord(info.chord, { ...view, preferFlats });
}

export interface DiatonicChord {
  /** The chord in English names, spelled for the key. */
  symbol: string;
  /** Its degree in the key, as a Roman numeral. */
  numeral: string;
}

/**
 * The seven chords of a key, for a chord palette: of the major scale, or of
 * the natural minor scale for a key such as `Am`. Empty when the text is no key.
 */
export function diatonicChords(key: string): DiatonicChord[] {
  const info = keyInfo(key);
  if (!info) return [];
  const names = preferFlatsFor(key) ? FLAT_NAMES : SHARP_NAMES;
  const steps = info.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const qualities = info.minor
    ? ['m', 'dim', '', 'm', 'm', '', '']
    : ['', 'm', 'm', '', '', 'm', 'dim'];
  const numerals = info.minor
    ? ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']
    : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
  return steps.map((step, index) => ({
    symbol: (names[mod12(info.pitch + step)] ?? '') + (qualities[index] ?? ''),
    numeral: numerals[index] ?? '',
  }));
}

/** Where a bare `B` stands in a song: among its chords, or in its key. */
export type BareBPlace = 'chords' | 'key';

/** A song, or as much of one as holds chords and perhaps a key. */
type ChordsAndKey = Pick<Song, 'sections'> & { meta?: Pick<SongMeta, 'key'> };

// `B#` is among them: it is C in English names and B natural in Nordic, so
// it is read by the notation just as a B alone is.
const BARE_B = /^B(?![b♭])|\/B(?![b♭])/;

/**
 * The key of a song as a chord in the notation it was written in. Undefined
 * without a key, and for text that is no key: `Hello` has an H and tells
 * nothing of the notation.
 */
function writtenKey(song: ChordsAndKey): string | undefined {
  const key = song.meta?.key;
  return key ? (keyChord(key) ?? undefined) : undefined;
}

/**
 * Where a song has a bare `B`: a B that is no B flat, as a chord, as the
 * bass of one or as the key. A `B#` counts, since its pitch too depends on
 * the notation. Empty when the song has none.
 */
export function bareBPlaces(song: ChordsAndKey): BareBPlace[] {
  const places: BareBPlace[] = [];
  if (chordSymbols(song).some((chord) => !isAnnotation(chord) && BARE_B.test(chord))) {
    places.push('chords');
  }
  const key = writtenKey(song);
  if (key && BARE_B.test(key)) places.push('key');
  return places;
}

/**
 * Whether a song has a bare `B`, among its chords or as its key. Without an H
 * or a Bb beside it, the notation it was written in cannot be told from the
 * song alone.
 */
export function hasBareB(song: ChordsAndKey): boolean {
  return bareBPlaces(song).length > 0;
}

/**
 * Guesses the notation a song was written in from its chords and its key;
 * see {@link detectNotation}.
 */
export function detectSongNotation(song: ChordsAndKey): 'nordic' | 'english' | null {
  const key = writtenKey(song);
  return detectNotation(key ? [...chordSymbols(song), key] : chordSymbols(song));
}

/**
 * A song whose chords and key were written in `notation`, as it is stored: in
 * English names. Use it on a parsed song before keeping it.
 */
export function importNotation(song: Song, notation: Notation): Song {
  const fixed = mapChords(song, (chord) =>
    isAnnotation(chord) ? chord : (toStoredChord(chord, notation) ?? chord)
  );
  // `B-dur` is the key of B: read as the chord it names, like the chords.
  // Text that is no key is kept as it is.
  const key = fixed.meta.key ? toStoredKey(fixed.meta.key, notation) : null;
  return key ? { ...fixed, meta: { ...fixed.meta, key } } : fixed;
}
