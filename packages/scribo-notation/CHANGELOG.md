# @eventuras/scribo-notation

## 0.1.0

### Minor Changes

- [#66](https://github.com/losol/scribo/pull/66) [`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39) Thanks [@losolio](https://github.com/losolio)! - First release: written music for Scribo.
  
  - **On the score engine of `@eventuras/scribo-music-core`**, which reads the text format (`3/4 | G4:q B4:q D5:q | C5:h B4:q | G4:h.`) and lays a part out. This package draws it and puts it in an editor; it has no engine of its own and does not re-export it.
  - **`ScoreView` at `./react`** draws a part as one accessible SVG, sized to its box, with marks on judged notes, lit and current notes, and a playhead that follows a clock. Its glyphs are plain SVG paths, exported too. Colours come from `currentColor` and `--scribo-notation-…` CSS variables, so a score follows a dark theme with nothing set.
  - **A notation block for the core.** `NotationExtension` adds a block that stores its source as written, a toolbar item and `INSERT_NOTATION_COMMAND` to insert one, and Enter on a selected block to open it. `NotationReactExtension` draws it as a score with a text alternative that names its time signature and bars. A click, the Edit button or Enter opens the source under a live preview; Escape, Ctrl+Enter or leaving the field draws it again, as one step of the history. A source that does not read is kept and shown with what is wrong.
  - **Markdown**: with the core's Markdown extension, a block is a fenced `notation` code block, with an optional view (` ```notation rhythm `), and round-trips as written, a broken block included (Lexical's Markdown import still trims trailing spaces from a body line that looks like inline code, ```` ```x``` ````, as it does in any code block). `NOTATION_TRANSFORMER` is in `./markdown`.

### Patch Changes

- Updated dependencies [[`23bd302`](https://github.com/losol/scribo/commit/23bd302161d467bba69c7329bb48fa1747064a39)]:
  - @eventuras/scribo-music-core@0.1.0
