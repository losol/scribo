---
"@eventuras/scribo-music-core": minor
---

New `detectSongFormat(text)` in `./song` and the root entry: tells whether a text is a song, and whether it is ChordPro or chords over lyrics, so an app can pick `parseChordPro` or `parseChordsOverLyrics` for it, or leave the text alone. It returns `'chordpro'`, `'chords-over-lyrics'` or `null`. It is strict on purpose, for a paste: one line is never a song, prose with a stray `[note]` or `[A]` is not one, nor is a lone word such as `A`, and text longer than the new `SONG_TEXT_LIMIT` (100 000 characters) is not read. The type `SongTextFormat` names its answers. See the README for the whole rule.
