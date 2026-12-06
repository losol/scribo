---
"@eventuras/scribo-chords": minor
---

**Breaking: the song model moved to `@eventuras/scribo-music-core`.** The `./song` entry is gone, and nothing of the model is re-exported from this package. Everything that was in `@eventuras/scribo-chords/song` is in `@eventuras/scribo-music-core/song` under the same names, and works as before. Install `@eventuras/scribo-music-core` and change the import:

```diff
- import { parseChordPro, SAMPLE_CHORDPRO, viewSong, type ViewSettings } from "@eventuras/scribo-chords/song";
+ import { parseChordPro, SAMPLE_CHORDPRO, viewSong, type ViewSettings } from "@eventuras/scribo-music-core/song";
```

The editor, the reader, play mode and the Markdown transformer are unchanged and stay here. This package now depends on `@eventuras/scribo-music-core`.
