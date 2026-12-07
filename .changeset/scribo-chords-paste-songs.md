---
"@eventuras/scribo-chords": minor
---

**Pasting a song gives a song.** Plain text pasted into an editor with `ChordsExtension` that reads as a song, in ChordPro (`{start_of_chorus}`, `[G]words`) or as chords over lyrics (chord names on a line above the words, with labels such as `[Verse 1]`, `Chorus:` or `Refreng`), now becomes section headings and lines with chords, as an import builds them, and not text.

- In a song, it goes in at the caret, splitting the line. The song keeps its own title and facts: `{title}`, `{key}`, `{capo}` and the other directives of the pasted text are not read.
- In a paragraph outside a song, it becomes a new song, which takes the title and facts of the text.
- Chords are read as typed ones are: as shown under the current view, in the notation of the text when it has an H or a Bb.
- One paste is one undo step.
- Everything else pastes as before: text that is no song (one line, prose with a stray `[A]`, a lone `A`), a copy from a Lexical editor, and a paste into a tab, a list, a quote, a heading or a code block.

Which text is a song is decided by `detectSongFormat` from `@eventuras/scribo-music-core/song`. Turn the paste off with `configExtension(ChordsExtension, { pasteSongs: false })`; `ChordsConfig` gains `pasteSongs`.
