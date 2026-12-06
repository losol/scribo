# @eventuras/scribo-music-core

## 0.1.0

### Minor Changes

- [#66](https://github.com/losol/scribo/pull/66) [`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39) Thanks [@losolio](https://github.com/losolio)! - First release: music for Scribo in plain TypeScript, with no dependencies at all, no React, no Lexical and no DOM. It runs in a browser, on a server, in an Expo app or a game.
  
  - **A score engine at `./score`**: exact fractions for time, spelled pitches, a score model with validation and timing, a text format short enough to write a tune in a line (`3/4 | G4:q B4:q D5:q | C5:h B4:q | G4:h.`), and a layout of a part as a line of rhythm or on a staff, with a playhead, marks and a scrolling lane. First written for Civitas, and moved here as it was.
  - **A song model at `./song`**: chords and keys, transposing, capo, English and Nordic chord names, ChordPro in and out, chords over lyrics, a song as text and as Markdown, and `SAMPLE_CHORDPRO`. It was `@eventuras/scribo-chords/song` until now, and is moved here unchanged.
  - **Everything from the root entry** as well. Both parts call their parser's options `ParseOptions`; the root entry names them `PartParseOptions` and `ChordProParseOptions`.
