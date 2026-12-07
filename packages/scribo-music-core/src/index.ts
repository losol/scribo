/**
 * Music in plain TypeScript, with no dependencies: the score engine of
 * `./score` and the song model of `./song`, both from here. No Lexical, no
 * React, no DOM, so it runs the same in a browser, in an app on a phone, in a
 * game and on a server.
 *
 * Each part also has an entry of its own, which loads nothing of the other.
 * Both parts call their parser's options `ParseOptions`; here each gets a name
 * of its own, so both parts are listed module by module. A test keeps the
 * lists in step with the two entries.
 */
export * as fractions from './score/fraction.js';
export { type Fraction, frac } from './score/fraction.js';
export * from './score/layout.js';
export * from './score/pitch.js';
export * from './score/score.js';
export {
  formatEvent,
  formatPart,
  NotationTextError,
  type ParseOptions as PartParseOptions,
  parseEvent,
  parsePart,
} from './score/text.js';
export * from './score/views.js';
// The song model, as `./song` has it.
export {
  formatChordPro,
  formatLyricLine,
  isChordLine,
  type ParseOptions as ChordProParseOptions,
  parseChordPro,
  parseChordsOverLyrics,
  parseLyricLine,
} from './song/chordpro.js';
export {
  annotationText,
  type BareBPlace,
  bareBPlaces,
  chordSymbols,
  type DiatonicChord,
  detectNotation,
  detectSongNotation,
  diatonicChords,
  hasBareB,
  hasMoreFlats,
  importNotation,
  isAnnotation,
  isKey,
  keyChord,
  mod12,
  type ParsedChord,
  parseChord,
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
} from './song/chords.js';
export { detectSongFormat, SONG_TEXT_LIMIT, type SongTextFormat } from './song/detect.js';
export {
  isEmptySong,
  type ReadOptions,
  type ReadResult,
  readChordPro,
  readSong,
} from './song/read.js';
export { SAMPLE_CHORDPRO } from './song/sample.js';
export {
  chordProBlocks,
  formatSongMarkdown,
  formatSongText,
  type SongTextOptions,
} from './song/text.js';
export {
  DEFAULT_VIEW,
  type Notation,
  type SectionKind,
  type Segment,
  type Song,
  type SongLine,
  type SongMeta,
  type SongSection,
  type ViewSettings,
} from './song/types.js';
