# @eventuras/scribo-chords

## 0.4.1

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-core@0.2.2
  - @eventuras/scribo-music-core@0.2.1

## 0.4.0

### Minor Changes

- [#70](https://github.com/losol/scribo/pull/70) [`53c3b58`](https://github.com/losol/scribo/commit/53c3b586828cce9c90ba4ed136c01e6357bf62da) Thanks [@losolio](https://github.com/losolio)! - **Pasting a song gives a song.** Plain text pasted into an editor with `ChordsExtension` that reads as a song, in ChordPro (`{start_of_chorus}`, `[G]words`) or as chords over lyrics (chord names on a line above the words, with labels such as `[Verse 1]`, `Chorus:` or `Refreng`), now becomes section headings and lines with chords, as an import builds them, and not text.
  
  - In a song, it goes in at the caret, splitting the line. The song keeps its own title and facts: `{title}`, `{key}`, `{capo}` and the other directives of the pasted text are not read.
  - In a paragraph outside a song, it becomes a new song, which takes the title and facts of the text.
  - Chords are read as typed ones are: as shown under the current view, in the notation of the text when it has an H or a Bb.
  - One paste is one undo step.
  - Everything else pastes as before: text that is no song (one line, prose with a stray `[A]`, a lone `A`), a copy from a Lexical editor, and a paste into a tab, a list, a quote, a heading or a code block.
  
  Which text is a song is decided by `detectSongFormat` from `@eventuras/scribo-music-core/song`. Turn the paste off with `configExtension(ChordsExtension, { pasteSongs: false })`; `ChordsConfig` gains `pasteSongs`.

### Patch Changes

- Updated dependencies [[`53c3b58`](https://github.com/losol/scribo/commit/53c3b586828cce9c90ba4ed136c01e6357bf62da)]:
  - @eventuras/scribo-music-core@0.2.0

## 0.3.1

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.
- Updated dependencies [[`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636), [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636)]:
  - @eventuras/scribo-core@0.2.1
  - @eventuras/scribo-music-core@0.1.1

## 0.3.0

### Minor Changes

- [#66](https://github.com/losol/scribo/pull/66) [`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39) Thanks [@losolio](https://github.com/losolio)! - **Breaking: the song model moved to `@eventuras/scribo-music-core`.** The `./song` entry is gone, and nothing of the model is re-exported from this package. Everything that was in `@eventuras/scribo-chords/song` is in `@eventuras/scribo-music-core/song` under the same names, and works as before. Install `@eventuras/scribo-music-core` and change the import:
  
  ```diff
  - import { parseChordPro, SAMPLE_CHORDPRO, viewSong, type ViewSettings } from "@eventuras/scribo-chords/song";
  + import { parseChordPro, SAMPLE_CHORDPRO, viewSong, type ViewSettings } from "@eventuras/scribo-music-core/song";
  ```
  
  The editor, the reader, play mode and the Markdown transformer are unchanged and stay here. This package now depends on `@eventuras/scribo-music-core`.

### Patch Changes

- Updated dependencies [[`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39)]:
  - @eventuras/scribo-music-core@0.1.0

## 0.2.0

### Minor Changes

- [#65](https://github.com/losol/scribo/pull/65) [`e1d9346`](https://github.com/losol/scribo/commit/e1d934684746a80197be0beac9c87bbc6814ee8c) Thanks [@losolio](https://github.com/losolio)! - Fixes and helpers for apps that keep songs in their own documents.
  
  - **`songOf` no longer throws on a damaged tree.** `songOf`, `songsOf` and `songOfSerializedNode` take nothing about the stored JSON on trust: a state that is no editor state has no song (`songOf` gives `null`), a block that is no node is passed over, a fact of the wrong type is dropped and a section of an unknown kind is read as `other`.
  - **`isKey` is stricter.** A key is a root, major or minor, with an optional `-dur` or `-moll`: `G`, `Am`, `Bb`, `A-moll`. `isKey("Bm7")` and `isKey("G/B")` are now false, and `transposeKey`, `shownKey`, `diatonicChords` and `preferFlatsFor` treat such text as no key.
  - **Keys are stored in English names.** New `toStoredKey(typed, notation)` beside `toStoredChord` (`H` becomes `B`, a Nordic `B-dur` becomes `Bb`), and `keyChord`, the step from `B-dur` to `B`, is exported. `importNotation` reads `-moll` and leaves text that is no key as it is.
  - **One ChordPro reader.** New `readChordPro(text, { notation? })` returns `{ song, notation }` in stored English names, `{ ambiguous: "B", where }` for a bare B the app has to ask about, or `{ empty: true }`. `readSong` does the same for a song parsed another way. Also new: `bareBPlaces`, `detectSongNotation` and `isEmptySong`.
  - **`hasBareB` looks at the key too.** A Nordic file with `{key: B}` and only Gm and F chords is now seen as ambiguous. A `B#` counts as well: it is C in English names and B natural in Nordic.
  - **`setSongMeta(editor, patch)`** sets the title and the facts of the document's first song in one step, and `$setSongMeta(patch, node)` does it inside an update. What the patch leaves out stays, and `null` removes a fact.
  - **A `title` prop on `SongReader` and `PlayMode`**, for an app whose own title should win over the song's. Without it the song's own title is shown, as before.
  - **Section words in one place.** The words for the headings of new sections live on the editor and can change at run time with `setSectionLabels(editor, labels)`; `getSectionLabels` and `getSectionLabelsSignal` read them. `SectionButtons` writes the `sections` of its labels to its editor and its buttons show the editor's words, so a button and the heading it adds always agree, and a change of language needs no remount. `ChordsOutput` gains `sectionLabelsSignal`; its `sectionLabels` is now read-only and always current.

### Patch Changes

- Updated dependencies [[`3d7de2f`](https://github.com/losol/scribo/commit/3d7de2f8659fa251c8c47f4d1bc25cb33a61ae54)]:
  - @eventuras/scribo-core@0.2.0

## 0.1.0

### Minor Changes

- [#47](https://github.com/losol/scribo/pull/47) [`55e7a49`](https://github.com/losol/scribo/commit/55e7a494a32159e013e206d73a243af3fc4410e1) Thanks [@losolio](https://github.com/losolio)! - First release: songs with chords, as an extension for editors built on `@eventuras/scribo-core`. The core stays free of music; an editor that wants songs adds this package.
  
  - `@eventuras/scribo-chords/song` is the song model in plain TypeScript, with no Lexical, React or DOM: chord parsing, transposing, capo, H or B notation, ChordPro in and out, chords written above the lyrics, and a song as plain text.
  - `@eventuras/scribo-chords` is the Lexical extension: song, section, line and chord nodes, typing `[Am]` to make a chord, commands, toolbar items for the core's toolbar, and a song in Markdown as a fenced `chordpro` block. It runs without a DOM, for servers and tests. `SongDocumentExtension` makes a whole document one song.
  - `@eventuras/scribo-chords/markdown` has `CHORDPRO_TRANSFORMER`, the Markdown transformer itself. It is the only entry whose types need `@lexical/markdown`; the extension contributes the transformer without it.
  - `@eventuras/scribo-chords/react` has the chord chip that draws chords in an editor, a chord palette for the song's key, section buttons and view controls, and `SongReader` and `PlayMode`, which are drawn from the song model without an editor.
  - `@eventuras/scribo-chords/style.css` styles all of it, with every class prefixed `scribo-chords-` and the colours as CSS variables.
  
  Stored chords are English names at sounding pitch. Transpose, capo and notation are view settings and never change the stored document. Brackets that are text in a loaded song (`\[sic\]` in ChordPro) stay text while the song is edited. React, `@lexical/react` and `@lexical/markdown` are optional peers. The README lists the decisions that are still open.
