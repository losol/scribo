# @eventuras/scribo-notation

## 0.1.3

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-core@0.2.2
  - @eventuras/scribo-music-core@0.2.1

## 0.1.2

### Patch Changes

- Updated dependencies [[`53c3b58`](https://github.com/losol/scribo/commit/53c3b586828cce9c90ba4ed136c01e6357bf62da)]:
  - @eventuras/scribo-music-core@0.2.0

## 0.1.1

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.
- Updated dependencies [[`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636), [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636)]:
  - @eventuras/scribo-core@0.2.1
  - @eventuras/scribo-music-core@0.1.1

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
