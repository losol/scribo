---
"@eventuras/scribo-chords": minor
---

Fixes and helpers for apps that keep songs in their own documents.

- **`songOf` no longer throws on a damaged tree.** `songOf`, `songsOf` and `songOfSerializedNode` take nothing about the stored JSON on trust: a state that is no editor state has no song (`songOf` gives `null`), a block that is no node is passed over, a fact of the wrong type is dropped and a section of an unknown kind is read as `other`.
- **`isKey` is stricter.** A key is a root, major or minor, with an optional `-dur` or `-moll`: `G`, `Am`, `Bb`, `A-moll`. `isKey("Bm7")` and `isKey("G/B")` are now false, and `transposeKey`, `shownKey`, `diatonicChords` and `preferFlatsFor` treat such text as no key.
- **Keys are stored in English names.** New `toStoredKey(typed, notation)` beside `toStoredChord` (`H` becomes `B`, a Nordic `B-dur` becomes `Bb`), and `keyChord`, the step from `B-dur` to `B`, is exported. `importNotation` reads `-moll` and leaves text that is no key as it is.
- **One ChordPro reader.** New `readChordPro(text, { notation? })` returns `{ song, notation }` in stored English names, `{ ambiguous: "B", where }` for a bare B the app has to ask about, or `{ empty: true }`. `readSong` does the same for a song parsed another way. Also new: `bareBPlaces`, `detectSongNotation` and `isEmptySong`.
- **`hasBareB` looks at the key too.** A Nordic file with `{key: B}` and only Gm and F chords is now seen as ambiguous. A `B#` counts as well: it is C in English names and B natural in Nordic.
- **`setSongMeta(editor, patch)`** sets the title and the facts of the document's first song in one step, and `$setSongMeta(patch, node)` does it inside an update. What the patch leaves out stays, and `null` removes a fact.
- **A `title` prop on `SongReader` and `PlayMode`**, for an app whose own title should win over the song's. Without it the song's own title is shown, as before.
- **Section words in one place.** The words for the headings of new sections live on the editor and can change at run time with `setSectionLabels(editor, labels)`; `getSectionLabels` and `getSectionLabelsSignal` read them. `SectionButtons` writes the `sections` of its labels to its editor and its buttons show the editor's words, so a button and the heading it adds always agree, and a change of language needs no remount. `ChordsOutput` gains `sectionLabelsSignal`; its `sectionLabels` is now read-only and always current.
