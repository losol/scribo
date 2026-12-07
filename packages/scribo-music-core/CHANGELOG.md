# @eventuras/scribo-music-core

## 0.2.1

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.

## 0.2.0

### Minor Changes

- [#70](https://github.com/losol/scribo/pull/70) [`53c3b58`](https://github.com/losol/scribo/commit/53c3b586828cce9c90ba4ed136c01e6357bf62da) Thanks [@losolio](https://github.com/losolio)! - New `detectSongFormat(text)` in `./song` and the root entry: tells whether a text is a song, and whether it is ChordPro or chords over lyrics, so an app can pick `parseChordPro` or `parseChordsOverLyrics` for it, or leave the text alone. It returns `'chordpro'`, `'chords-over-lyrics'` or `null`. It is strict on purpose, for a paste: one line is never a song, prose with a stray `[note]` or `[A]` is not one, nor is a lone word such as `A`, and text longer than the new `SONG_TEXT_LIMIT` (100 000 characters) is not read. The type `SongTextFormat` names its answers. See the README for the whole rule.

## 0.1.1

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.

## 0.1.0

### Minor Changes

- [#66](https://github.com/losol/scribo/pull/66) [`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39) Thanks [@losolio](https://github.com/losolio)! - First release: music for Scribo in plain TypeScript, with no dependencies at all, no React, no Lexical and no DOM. It runs in a browser, on a server, in an Expo app or a game.
  
  - **A score engine at `./score`**: exact fractions for time, spelled pitches, a score model with validation and timing, a text format short enough to write a tune in a line (`3/4 | G4:q B4:q D5:q | C5:h B4:q | G4:h.`), and a layout of a part as a line of rhythm or on a staff, with a playhead, marks and a scrolling lane. First written for Civitas, and moved here as it was.
  - **A song model at `./song`**: chords and keys, transposing, capo, English and Nordic chord names, ChordPro in and out, chords over lyrics, a song as text and as Markdown, and `SAMPLE_CHORDPRO`. It was `@eventuras/scribo-chords/song` until now, and is moved here unchanged.
  - **Everything from the root entry** as well. Both parts call their parser's options `ParseOptions`; the root entry names them `PartParseOptions` and `ChordProParseOptions`.
