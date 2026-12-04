# @eventuras/scribo-chords

## 0.1.0

### Minor Changes

- [#47](https://github.com/losol/scribo/pull/47) [`55e7a49`](https://github.com/losol/scribo/commit/55e7a494a32159e013e206d73a243af3fc4410e1) Thanks [@losolio](https://github.com/losolio)! - First release: songs with chords, as an extension for editors built on `@eventuras/scribo-core`. The core stays free of music; an editor that wants songs adds this package.
  
  - `@eventuras/scribo-chords/song` is the song model in plain TypeScript, with no Lexical, React or DOM: chord parsing, transposing, capo, H or B notation, ChordPro in and out, chords written above the lyrics, and a song as plain text.
  - `@eventuras/scribo-chords` is the Lexical extension: song, section, line and chord nodes, typing `[Am]` to make a chord, commands, toolbar items for the core's toolbar, and a song in Markdown as a fenced `chordpro` block. It runs without a DOM, for servers and tests. `SongDocumentExtension` makes a whole document one song.
  - `@eventuras/scribo-chords/markdown` has `CHORDPRO_TRANSFORMER`, the Markdown transformer itself. It is the only entry whose types need `@lexical/markdown`; the extension contributes the transformer without it.
  - `@eventuras/scribo-chords/react` has the chord chip that draws chords in an editor, a chord palette for the song's key, section buttons and view controls, and `SongReader` and `PlayMode`, which are drawn from the song model without an editor.
  - `@eventuras/scribo-chords/style.css` styles all of it, with every class prefixed `scribo-chords-` and the colours as CSS variables.
  
  Stored chords are English names at sounding pitch. Transpose, capo and notation are view settings and never change the stored document. Brackets that are text in a loaded song (`\[sic\]` in ChordPro) stay text while the song is edited. React, `@lexical/react` and `@lexical/markdown` are optional peers. The README lists the decisions that are still open.
