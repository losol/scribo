# @eventuras/scribo-notation

Written music for Scribo: an SVG renderer for React, and a notation block for editors built on [`@eventuras/scribo-core`](https://github.com/losol/scribo/tree/main/packages/scribo-core).

The score engine it draws, with the text format and the layout, is [`@eventuras/scribo-music-core`](https://github.com/losol/scribo/tree/main/packages/scribo-music-core), in plain TypeScript with no dependencies. This package depends on it and does not pass it on: import the engine from there. `ScoreView` draws a part with no editor at all, so a game can mark the notes it has judged and move a playhead along it. In an editor, a block of music is stored as its text, drawn as a score, and kept in Markdown as a fenced `notation` code block. Like the core, it asks the app for Lexical as peer dependencies, in the core's range (`>=0.50.0 <0.55.0` today).

```bash
pnpm add @eventuras/scribo-core @eventuras/scribo-music-core @eventuras/scribo-notation
```

## The entries

| Import | What it is | Needs |
| --- | --- | --- |
| `@eventuras/scribo-notation` | The Lexical extension: the notation node, commands, a toolbar item, Enter to open a selected block, the block in Markdown. | `lexical`, scribo-core and scribo-music-core. Runs without a DOM. |
| `@eventuras/scribo-notation/markdown` | `NOTATION_TRANSFORMER`, the Markdown transformer of a block, for a transformer list of your own. | `@lexical/markdown`, for its type. |
| `@eventuras/scribo-notation/react` | `ScoreView`, which draws a part as SVG; the glyph paths it draws with; the block an editor draws its notation with; `NotationReactExtension`. | `react`. |
| `@eventuras/scribo-notation/style.css` | The styles for all of the above. | |

`react` and `@lexical/markdown` are optional peer dependencies: install them when you use the entry that needs them. Nothing in the package needs `@lexical/react` or `react-dom`; an app that mounts an editor with React has those already.

## The text format

```
3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.
4/4 | q q h | e e e e q rq | q. e h | w
```

Bars are split by `|`, and an event is a value letter (`w h q e s`), with dots, `r` for a rest, `~` for a tie and a pitch before a colon (`F#4:h.`). Before the first bar come a time signature, a key signature (`K:1`) and a clef. The format, the score model and the layout are described in the [README of `@eventuras/scribo-music-core`](https://github.com/losol/scribo/tree/main/packages/scribo-music-core), with the seam where tablature would go.

## Drawing a part with React

```tsx
import "@eventuras/scribo-notation/style.css";
import { ScoreView } from "@eventuras/scribo-notation/react";
import { parsePart } from "@eventuras/scribo-music-core/score";

const part = parsePart("4/4 | q q e e q | h rq q");

<ScoreView part={part} view="rhythm" label="Rhythm in 4/4, 2 bars" />;
```

`ScoreView` lays the part out to the width of its box and draws it as one SVG with `role="img"` and the `label` as its accessible name. A screen reader reads nothing inside a picture, so the marks are also listed, visually hidden, beside it, and the picture names that list as its description: "Bar 2, note 1: Not played." Its props:

| Prop | What |
| --- | --- |
| `part`, `view`, `label` | The part, `rhythm` or `staff`, and what a screen reader is told the picture is. |
| `marks` | Marks on events by their index: `{ tone: "right" \| "near" \| "wrong", sign, label }`. A mark is a colour, a sign under the note and words for a screen reader, never the colour alone. |
| `lit` | Events sounding now, lit with a ring. |
| `current` | The event to show as the current one, with a ring and an arrow, where no playhead glides. |
| `clock` | Read every frame: where the music is in whole notes, or null while it is not playing. The playhead follows it. |
| `scale` | Pixels per staff unit, 1.5 by default: the largest the score is drawn. It is drawn smaller in a narrow box. |
| `bare` | The notes alone, with no time signature or bar lines. |
| `fit` | `{ bars, min }`: put that many bars on a line, drawn smaller where need be but never under `min`. |
| `className` | Added to the wrapper's `scribo-notation-score`. |
| `labels` | Words for the marks, as a screen reader is told them (`mark`, below); else the labels context's, else English. |

The glyphs are drawn by hand as plain SVG paths (`TREBLE_CLEF`, `BASS_CLEF`, `RESTS`, `ACCIDENTALS`, `FLAG_PATH`, …), not taken from a music font, and are exported for a renderer of your own.

## An editor with notation

```tsx
import "@eventuras/scribo-notation/style.css";
import { BaseExtension, ToolbarExtension } from "@eventuras/scribo-core";
import { MarkdownExtension } from "@eventuras/scribo-core/markdown";
import { NotationReactExtension } from "@eventuras/scribo-notation/react";
import { Toolbar } from "@eventuras/scribo-react";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";
import { defineExtension } from "lexical";

const editor = defineExtension({
  name: "my-editor",
  dependencies: [BaseExtension, ToolbarExtension, MarkdownExtension, NotationReactExtension],
});

<LexicalExtensionComposer extension={editor} contentEditable={null}>
  <Toolbar />
  <ContentEditable />
</LexicalExtensionComposer>;
```

`NotationReactExtension` is `NotationExtension` with its blocks drawn by React. `NotationExtension` alone holds and converts blocks and draws nothing, for an editor on a server. It contributes by itself:

- the **notation node**, a block that stores its `source` as written and, where one is asked for, a `view`;
- a **toolbar item** in the `insert` group (`NOTATION_ITEM`, label "Notation", icon `notation`), and `INSERT_NOTATION_COMMAND`, which takes nothing, a source, or `{ source, view }`. A block inserted into an empty paragraph takes its place; otherwise it goes after the block the selection is in. A paragraph is added after it when it would be the last block, so there is always somewhere to type. It is then selected and opened. A new block starts with `4/4 | q q q q`, or the `defaultSource` of its config;
- **Enter on a selected block** opens its source, ahead of rich text's new paragraph; `EDIT_NOTATION_COMMAND` opens the selected block, or a block by its key;
- with the core's **Markdown extension**, the block in Markdown (below), and the shortcut: a paragraph of `` ```notation `` and a space becomes a new block, opened.

`openNotationSource`, `closeNotationSource`, `getEditingNotation` and `getNotationEditingSignal` read and set which block is open. That is a state of the view, kept beside the document and never written to it. A read-only editor opens nothing and closes what was open; a block that is removed is closed. `setNotationSource(editor, key, source, view?)` writes a block as one step of the history.

### How a block behaves

- **Shown**, a block that reads is drawn with `ScoreView` in the view it asks for: on a staff when any note has a pitch, else as a rhythm line. The picture's accessible name names the music, its time signature and its bars: "Melody in 3/4, 4 bars". The block is a group named "Music notation".
- **A source that does not read** is shown as its text, with what is wrong under it: "This notation does not read: bar 2: adds up to 3/4, not 1/1." It is never changed or dropped.
- **Opening**: a click on the picture, the block's Edit button (reached with Tab; shown on hover and keyboard focus, always on touch screens), or Enter while the block is selected with the arrow keys. The source opens in a text field below a live preview, focused. A mistake is said as it is typed, and the field is marked `aria-invalid`.
- **Closing**: Escape, Ctrl+Enter (⌘+Enter on a Mac) or leaving the field. What was typed is written to the block as one step that undo takes back, and the music is shown again. After Escape or Ctrl+Enter the block is left selected and the editor focused, so the arrow keys go on from there and Enter opens it again. What was typed is also written, as one step, when the field closes another way: another block opened with `EDIT_NOTATION_COMMAND`, or the editor made read-only.
- Keys typed in the field stay in the field: Enter is a new line, and Backspace and Ctrl+Z do not touch the document.
- A **read-only** editor shows the music and its text alternative, and has no Edit button.

The words are English by default. Give your own with `NotationLabelsContext` around the editor; any you leave out stay English:

```tsx
import { NotationLabelsContext } from "@eventuras/scribo-notation/react";

<NotationLabelsContext.Provider
  value={{
    block: "Noter",
    edit: "Rediger",
    describe: ({ time, bars, view }) => `${view === "staff" ? "Melodi" : "Rytme"} i ${time}, ${bars} takter`,
  }}
>
  {/* the editor */}
</NotationLabelsContext.Provider>
```

The labels are `block`, `describe(facts)`, `edit`, `source` (the field's name), `sourceHint`, `invalid(message)` and `mark({ bar, note, label, tone })`, the last for the marks of a `ScoreView`, which reads the same context. To draw blocks with a component of your own, set `decorateNotation` on `NotationExtension` with `configExtension`; `NotationBlock` is exported to build on. `readNotation(source, view?)` reads a block's source without throwing, and `notationFacts(part, view)` gives what its text alternative is made from.

### In Markdown

A block is a fenced code block with the language `notation`, and the view after it where one is asked for:

````markdown
```notation
3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.
```

```notation rhythm
4/4 | E4:q G4:e G4:e A4:q G4:q | E4:h~ E4:q rq
```
````

- The lines between the fences are the block's source, as written: a source that does not read comes in as a block and goes out as it came, with its mistake.
- A source with a line of three or more backticks is written with a longer fence, so nothing in it can close the block. Spaces or a Windows line end (`\r`) after the backticks do not change that.
- A block whose closing fence is missing runs to the end of the document and is closed on export.
- A fence is written back with three backticks, unless the source needs more, whatever it was written with.
- Without the notation extension, the same block is an ordinary code block in the language `notation`, and stays one.

`formatNotationMarkdown(source, view?)` gives the Markdown of one block. For a transformer list of your own, `NOTATION_TRANSFORMER` is in `@eventuras/scribo-notation/markdown`.

## Styling

Every class starts with `scribo-notation-`. The score is drawn in `currentColor`, the colour of the text around it, so it follows a dark theme with nothing set. Colours and fonts are CSS variables, set on `:root` with no specificity, so set them anywhere:

```css
.my-sheet {
  --scribo-notation-ink: #1e2a2e;
  --scribo-notation-highlight: #6a3ea1;
}
```

| Variable | Default | What |
| --- | --- | --- |
| `--scribo-notation-ink` | unset: the text colour | The notes, lines and signs. |
| `--scribo-notation-font` | unset: the page's font | The time signature's numbers and the marks' signs. |
| `--scribo-notation-right` | `#1d6b35` | A note marked right. |
| `--scribo-notation-near` | `#8a5a00` | A note marked near. |
| `--scribo-notation-wrong` | `#b3261e` | A note marked wrong. |
| `--scribo-notation-highlight` | `#0b6a78` | The ring round a lit or current note, and the arrow over the current one. |
| `--scribo-notation-ring-opacity` | `0.2` | How strong the ring is. |
| `--scribo-notation-playhead` | unset: the highlight | The playhead. |
| `--scribo-notation-surface` | `transparent` | Behind a block in the editor. |
| `--scribo-notation-rule` | `#cfc6b0` | The outline of an open block, the field's border, the Edit button's border. |
| `--scribo-notation-focus` | `#0b6a78` | A selected block's outline, and the focused field and button. |
| `--scribo-notation-muted` | `#4a5558` | The Edit button and the hint under the field. |
| `--scribo-notation-error` | `#b3261e` | A source that does not read, and what is wrong with it. |
| `--scribo-notation-field-background` | `#ffffff` | The source field and the Edit button. |
| `--scribo-notation-field-text` | `#1e2a2e` | The source field's text. |
| `--scribo-notation-source-font` | a monospace stack | The source, in the field and where it does not read. |

## Next

- What the engine learns, the block draws: chords, voices, accidentals through a bar, ties and beams across a break and tablature are listed in the core's README.
- Playback is for the app: the layout gives each event its time, and `clock` moves a playhead.

## Develop

```bash
pnpm --filter @eventuras/scribo-notation dev          # the demo, from source
pnpm --filter @eventuras/scribo-notation test
pnpm --filter @eventuras/scribo-notation build
pnpm --filter @eventuras/scribo-notation build:site   # the demo, built to dist-site
pnpm --filter @eventuras/scribo-notation e2e          # browser checks of the built demo
```

The browser checks run the demo in Chromium through Playwright, at a desktop's width and a phone's. Playwright is not a dependency of this package: the script takes it from wherever Node finds it. They are a local check and not part of CI.

The glyphs and `ScoreView` were first written for Civitas and moved here as they were. Every tune in the demo and the tests is made up for this package. Do not put real tunes or lyrics in this repository.
