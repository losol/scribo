# @eventuras/scribo-music-core

Music in plain TypeScript, with no dependencies at all: no React, no Lexical, no DOM, no other package. It holds two things:

- **A score engine** for written music: exact fractions for time, spelled pitches, a score model, a text format short enough to write a tune in a line, and a layout of a part as a line of rhythm or on a staff, with each glyph placed and each event timed.
- **A song model** for songs with chords: chords and keys, transposing, capo, English and Nordic chord names, ChordPro in and out, chords over lyrics, and a song as text.

It runs the same in a browser, on a server, in an Expo app and in a game, and it is meant to: Civitas' games, an app on a phone or a future audio library can use it with nothing else installed. The editor packages are built on it. [`@eventuras/scribo-notation`](https://github.com/losol/scribo/tree/main/packages/scribo-notation) draws its scores in an editor and with React, and [`@eventuras/scribo-chords`](https://github.com/losol/scribo/tree/main/packages/scribo-chords) puts its songs in an editor, a reader and play mode. Neither has a copy of the model or passes it on: an app imports it from here.

```bash
pnpm add @eventuras/scribo-music-core
```

## The entries

| Import | What it is |
| --- | --- |
| `@eventuras/scribo-music-core` | Everything below, from one place. |
| `@eventuras/scribo-music-core/score` | The score engine. Loads nothing of the song model. |
| `@eventuras/scribo-music-core/song` | The song model. Loads nothing of the score engine. |

The two subpaths are there for the same reason as the subpaths of the other Scribo packages: an app that only shows songs loads no layout code, and the other way round. Use the root entry when you want both. Both parts call their parser's options `ParseOptions`; in the root entry they are `PartParseOptions` (for `parsePart`) and `ChordProParseOptions` (for `parseChordPro`), and each subpath has its own as `ParseOptions`.

The package is built as one ES module per source file and has `"sideEffects": false`, so a bundler keeps only what is used.

## Written music: the score engine

### The text format

```
3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.
4/4 | q q h | e e e e q rq | q. e h | w
```

Bars are split by `|`. Before the first bar, optionally: a time signature (`3/4`; else 4/4), a key signature (`K:1` is one sharp, `K:-2` two flats) and a clef (`treble`, `bass`). An event is a value letter (`w h q e s`: whole to sixteenth), one or two dots for a dotted one, `r` before it for a rest and `~` after it for a tie to the next note, which must be the same pitch, spelled the same (`E4:h~ E4:q`; not `C#4:h~ Db4:h`), or a rhythm note to a rhythm note. A note's pitch comes first with a colon: `F#4:h.`, where C4 is the middle C. A line of rhythm alone needs no pitches.

`parsePart` throws a `NotationTextError` naming the bar for a token that is no event, for a bar that does not add up to its time signature, or for an empty bar between two others (`| w | | w`). A `|` may open and close the line: `| w |` is one bar. `formatPart` writes a part back, and what it writes reads to the same part.

Not ABC: ABC's lengths are relative to a default length and its octaves follow the letter's case and commas, which read less plainly in a line of code. Reading ABC could be added beside this.

### In code

```ts
import { formatPart, layoutPart, parsePart, playheadAt, frac } from "@eventuras/scribo-music-core/score";

const part = parsePart("3/4 | E4:q G4:q E4:q | D4:h. | C4:q. D4:e E4:q | C4:h.");
const layout = layoutPart(part, { view: "staff", width: 600 });

layout.glyphs; // clefs, heads, stems, beams, bar lines…, each placed in staff units
playheadAt(layout, frac(3, 4)); // where a playhead is at the start of the second bar
formatPart(part); // the text again
```

| File | What | API |
| --- | --- | --- |
| `fraction.ts` | Exact fractions for time: a whole note is 1, a dotted quarter 3/8. Reduced, so equal lengths are equal. Exported as the namespace `fractions`, with `frac` and `Fraction`. | `frac`, `add`, `sub`, `mul`, `sum`, `compare`, `equals`, `toNumber`, `format` |
| `pitch.ts` | A pitch as written: letter, accidental (−2 to 2) and octave (the middle C is C4), so F♯4 and G♭4 are two notes on one key. Its key ("F#4", "Bb3"), its MIDI number, its step of the scale. | `parsePitch`, `pitchKey`, `midiOf`, `diatonicStep` |
| `score.ts` | The score model, for any instrument, its validation, and its events timed. | `Score`, `Part`, `Measure`, `ScoreEvent`, `Duration`, `durationValue`, `validateScore`, `timeline`, `barLength`, `beatLength`, `partLength`, `onBeat` |
| `text.ts` | The text format: read and written back. | `parsePart`, `parseEvent`, `formatPart`, `formatEvent`, `NotationTextError` |
| `views.ts` | The views and what layout asks of one (`ViewSpec`): where its lines are, where a note sits, where a rest hangs, which way a stem goes. `rhythm` (one line) and `staff` (five lines and a clef). | `VIEWS`, `RHYTHM_VIEW`, `STAFF_VIEW`, `ViewSpec`, `staffPosition`, `yOfPosition`, `ledgerPositions` |
| `layout.ts` | A part, a view and a width in; positioned glyphs out, and each event's place and time, for a playhead and marks. | `layoutScore`, `layoutPart`, `lineWidth`, `Glyph`, `Layout`, `playheadAt`, `eventAt`, `laneX`, `beamGroups`, `keyAlteration`, `eventRoom` |

### The score model

- A **score** has parts. A **part** has a time signature (`{ beats: 3, beatValue: 4 }`), a key signature if it wants one (`{ fifths: -1 }`: one flat), a clef where it is read on a staff (treble when not said), and measures.
- A **measure** holds events in order. An **event** is a note or a rest; a chord (several pitches on one stem) is to be one more kind of event, not a change to the others.
- Every event has a **duration**: a value (`base`: 1 whole, 2 half, 4 quarter, 8 eighth, 16 sixteenth) and 0–2 dots, worth an exact fraction of a whole note (`durationValue`). A note may be **tied** to the next: a note of the same pitch, spelled the same, or in a line of rhythm a note with no pitch.
- A note may have a **pitch**, spelled; a line of rhythm alone has none.
- `validateScore` says what is wrong: a bar that does not add up to its time signature, a tie to no note, or a tie to a note of another pitch (or another spelling of it: a tie is drawn level from one head to the next).

### The layout

`layoutPart(part, { view, width })` (or `layoutScore(score, …)` for a part of a score) works in staff units: a space between two lines is 10, a staff's top line at 0 and its bottom line at 40. Out come:

- **systems**, lines of music: as many measures as fit the width, at least one (at most `maxBars`, where given); each but a short last one stretched to the width; each as tall as the view's reach, or taller where a note's ledger lines, stem, beam or accidental reach further (`C3` on a treble staff); stacked with a gap, which `height` holds. Each starts with its clef where the view has one; the first has the key signature and the time signature;
- **measures**, their events spaced by length (a half note gets more room than a quarter, but not twice as much: `eventRoom`), each closed by a bar line, the last by a final one;
- **glyphs**, each a plain object with its system and its place: `lines`, `clef`, `accidental` (a key signature's, or a note's where the key does not give it, without memory through the bar for now), `time`, `barline`, `head` (whole, half or filled, with its staff position), `ledger`, `stem`, `flag`, `beam` (eighths or sixteenths of one value within one beat, no rest between), `dot`, `rest` (by value) and `tie` (on one system);
- with `bare`, the notes alone: no time signature and no bar lines (a symbol shown by itself);
- `lineWidth(part, { view, bars })` is the width a line of that many bars needs at its natural spacing: a page divides its box by it for the scale at which that many bars share a line, and lays out with `maxBars` so a line holds no more;
- **events**, each with its system, x, y, start and duration, so `playheadAt(layout, time)` puts a playhead at a time (gliding from one event to the next) and a page can mark a note by its index.

With `perWhole`, the part is laid out as a **lane**, as a rhythm game scrolls one: every bar on one system, no clef or time signature, each event's x at `origin + time × perWhole` (time in whole notes), and each bar line `LANE_BAR_LEAD` before its bar's first beat. `laneX(layout, time)` gives a time's x, so a page that moves the lane by `laneX(layout, now)` brings each note to its hit line on its beat. The width option is ignored; the width is the part's. A lane is the rhythm view's only: asked for in the staff view it throws.

A renderer only draws: where a glyph goes is decided here.

### The seam for tablature (not built)

A view is a `ViewSpec`, and `layoutPart` takes one in place of a view's name. Guitar tablature would be one more spec, and a little more:

- **The spec:** six lines (`lines`), no clef (a «TAB» mark instead), stems under the lines or none.
- **The mapping:** a `Tuning` (the open strings' pitches, E2 A2 D3 G3 B3 E4) and a rule picking a string and a fret for a pitch (the lowest fret, or the string nearest the last). `placeNote` returns the string's line as its `y`.
- **The glyph:** where `staff` gives a `head`, tab gives a `fret` (`{ kind: "fret", string, fret, x, y }`): one more member of the `Glyph` union, and one more case in a renderer. Rhythm in tab is shown by stems and beams, as here.
- **The score** needs nothing new: a note's pitch is enough; a string chosen by hand could be an optional field on a note.

### Next for the engine

- Chords (an event of several pitches), and voices.
- Accidentals remembered through a bar; courtesy accidentals.
- Ties and beams across a system's break; triplets (a tuplet's duration is already a fraction).
- Tablature, along the seam above.

## Songs with chords: the song model

```ts
import {
  formatChordPro,
  formatSongText,
  parseChordPro,
  viewSong,
} from "@eventuras/scribo-music-core/song";

const song = parseChordPro(`{title: Morning shift}
{key: G}
{start_of_verse: Verse 1}
[G]Coffee steams on the [D]quay
{end_of_verse}`);

// Two semitones up, in Nordic notation. The song itself is not changed.
const shown = viewSong(song, { transpose: 2, capo: 0, notation: "nordic" });

formatSongText(shown); // chords on their own lines above the lyrics
formatChordPro(song); // back to ChordPro, as stored
```

A `Song` is a title, some facts (`key`, `tempo`, …) and sections of lines; a line is a list of segments, each a chord and the text that follows it.

- **Stored chords are English names at sounding pitch**: `B` is B natural, `Bb` is B flat. A leading `*` makes an annotation (`*Slowly`), which is shown as text and never transposed.
- **Transpose, capo and notation are view settings.** `viewSong`, `shownChord` and `shownKey` give what to show; nothing is written back. The shown chord is the stored chord moved by `transpose − capo` semitones.
- **Notation** is `english` (B and Bb), `nordic` (H and B) or `mixed` (H and Bb, the common habit in Norway and the default).
- **A key is a root, major or minor**, and is stored in English names like the chords: `G`, `Am`, `Bb`. `isKey` says whether a text is one; `G-dur` and `A-moll` are keys too, and a chord that is more than a key, such as `Bm7` or `G/B`, is not. `toStoredKey(typed, notation)` gives a typed key as it is stored (`H` becomes `B`, `B-dur` in Nordic notation becomes `Bb`) and is what a key field should store; `shownKey` is the other way. `keyChord` is the step between them: a key as the chord it names, `G-dur` as `G`.
- **ChordPro**: `parseChordPro` and `formatChordPro` cover titles and facts, verse, chorus, bridge and tab environments, comments, `{chorus}` and inline `[chords]`. Directives they do not know are kept and written back. Lines outside an environment form one unlabelled section, and the blank lines between them are kept as empty lines. A tab is kept as written: brackets in it are text, in the editor of `@eventuras/scribo-chords` too. A literal bracket in lyrics is written with a backslash before it (`\[sic\]`); ChordPro has no agreed escape, so this is the package's own. `parseChordsOverLyrics` reads the other common form, chords on their own lines above the lyrics.

### Reading a ChordPro file

`parseChordPro` keeps chords and key as they were written. A file to be kept is read with `readChordPro`, which also tells the notation from the chords and the key and gives the song in stored English names:

```ts
import { readChordPro } from "@eventuras/scribo-music-core/song";

let result = readChordPro(text);
if ("ambiguous" in result) {
  // A bare B and neither an H nor a Bb; `result.where` is ["chords"], ["key"] or both.
  const notation = (await askIfBIsBFlat()) ? "nordic" : "english";
  result = readChordPro(text, { notation });
}
if ("song" in result) save(result.song); // result.notation: what it was read in, or null
else if ("empty" in result) say("Found no song in the text.");
```

The result is one of `{ song, notation }`, `{ ambiguous: "B", where }` and `{ empty: true }`, the last for a text without a line of text or chords, such as a file of directives alone, of blank lines or of comments without words. Text that is no key, such as `{key: Hello}`, tells nothing of the notation and is kept as written. `readSong(song, { notation? })` does the same for a song parsed another way, as with `parseChordsOverLyrics`. The steps are there on their own too: `isEmptySong`, `detectSongNotation` (chords and key), `bareBPlaces`, `hasBareB` (which looks at the key as well as the chords) and `importNotation`.

### Telling a song from other text

`detectSongFormat(text)` says whether a text is a song, and in which form: `'chordpro'`, `'chords-over-lyrics'` or `null`. It is the rule the editor of `@eventuras/scribo-chords` uses for a paste, so it leaves text alone unless more than one thing says song:

- Text of one line is never a song, nor is text longer than `SONG_TEXT_LIMIT` (100 000 characters), which is not read at all.
- **ChordPro** is a section environment (`{start_of_chorus}`, `{soc}`, `{chorus}`) with a line in it; a fact (`{title}`, `{key}`, `{capo}`, …) with a line that has a chord in brackets; or two lines with chords in brackets, where a chord stands as in a song: two in a line, or one after words or right before a word (`[G]Ropes`). Brackets that hold no chord (`[sic]`, `[1]`, `[Verse 1]`), a Markdown link (`[A](…)`) and a lettered choice (`[A] the morning ferry`) do not count.
- **Chords over lyrics** is a line of chords alone right above a line of words, where the chord line has two chords or more, or the text has a section label (`[Verse 1]`, `Chorus:`, `Refreng`). A lone `A`, or an outline lettered A, B, C, is no song.

ChordPro is tried first. Read the text with `parseChordPro` or `parseChordsOverLyrics` by the answer, and then with `readSong`. It is a heuristic: two lines of prose such as `Pick [A] or [B].` still pass for ChordPro.

### Songs in Markdown, and a sample

`formatSongMarkdown(song)` writes a song as a fenced `chordpro` block, and `chordProBlocks(markdown)` finds such blocks in Markdown, both without an editor; `formatSongText(song, options)` writes chords on their own lines above the lyrics. `SAMPLE_CHORDPRO` is a song made up for demos and tests.

## Where the two meet

The score engine and the song model were written apart, for Civitas and for Scribo, and meet only in this package. Where they do the same thing in the same way they share code: both count the semitones of the natural notes from one table (`src/note-letters.ts`, not exported). The rest overlaps without being the same, and is left as it was, for a later change that must not alter what either part does:

- **Accidentals.** A pitch has a number, −2 to 2, and reads `#`, `##`, `b` and `bb`; a chord root has `''`, `'#'` or `'b'`, reads `♯` and `♭` as well, and has no doubles.
- **Pitch and pitch class.** `parsePitch` reads a letter, an accidental and an octave (`F#4`); a chord root is a pitch class, 0 to 11, without an octave, and reads `H` and the Nordic `B`. `midiOf(pitch) % 12` is the pitch class of a chord root, but neither is written in terms of the other.
- **Names for a pitch class.** The song model spells a pitch class with its sharp or flat names to transpose a chord, and chooses between them by the key (`preferFlatsFor`); the score engine spells a pitch as it was written and has no such choice.
- **Keys.** A part's key signature is a count of fifths (`{ fifths: -1 }`); a song's key is a chord-like text (`Am`, `Bb`, `G-dur`), read with `isKey`. Turning one into the other is not built.
- **`mod12`** is the song model's; the score engine has no use for it yet.
- **Names.** Both have a `text.ts` (the score's text format, and a song as text) and a `ParseOptions`. The word notation is also used twice: the song model's `Notation` is how chords are named (`english`, `nordic`, `mixed`), not written music.

## Develop

```bash
pnpm --filter @eventuras/scribo-music-core test
pnpm --filter @eventuras/scribo-music-core build
```

A test in the package reads every module and fails on an import from outside it, or on anything of a browser or of Node, and checks that the manifest names no dependency.

Every tune and every song in this package and its tests is made up for it. Do not put real tunes or the lyrics of real songs in this repository.
