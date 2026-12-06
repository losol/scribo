---
"@eventuras/scribo-notation": minor
---

First release: written music for Scribo.

- **A score engine at `./score`**, in plain TypeScript with no Lexical, React or DOM: exact fractions for time, spelled pitches, a score model with validation and timing, a text format short enough to write a tune in a line (`3/4 | G4:q B4:q D5:q | C5:h B4:q | G4:h.`), and a layout of a part as a rhythm line or on a staff, with a playhead, marks and a scrolling lane.
- **`ScoreView` at `./react`** draws a part as one accessible SVG, sized to its box, with marks on judged notes, lit and current notes, and a playhead that follows a clock. Its glyphs are plain SVG paths, exported too. Colours come from `currentColor` and `--scribo-notation-…` CSS variables, so a score follows a dark theme with nothing set.
- **A notation block for the core.** `NotationExtension` adds a block that stores its source as written, a toolbar item and `INSERT_NOTATION_COMMAND` to insert one, and Enter on a selected block to open it. `NotationReactExtension` draws it as a score with a text alternative that names its time signature and bars. A click, the Edit button or Enter opens the source under a live preview; Escape, Ctrl+Enter or leaving the field draws it again, as one step of the history. A source that does not read is kept and shown with what is wrong.
- **Markdown**: with the core's Markdown extension, a block is a fenced `notation` code block, with an optional view (` ```notation rhythm `), and round-trips as written, a broken block included. `NOTATION_TRANSFORMER` is in `./markdown`.
