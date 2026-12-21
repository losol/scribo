# @eventuras/scribo-core

## 0.2.2

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.

## 0.2.1

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.

## 0.2.0

### Minor Changes

- [#62](https://github.com/losol/scribo/pull/62) [`3d7de2f`](https://github.com/losol/scribo/commit/3d7de2f8659fa251c8c47f4d1bc25cb33a61ae54) Thanks [@losolio](https://github.com/losolio)! - `importJSON` accepts the empty root that `exportJSON` gives for an editor that never had content, and imports it as one empty paragraph in that root. It used to throw, because Lexical's `setEditorState` refuses an empty state. The new `emptyDocument()` is the JSON of a new document, one empty paragraph.
  
  Checklists, in the new entry `@eventuras/scribo-core/extensions/checklist`: `ChecklistExtension` on Lexical's own check list, with a `check` toolbar item, `TOGGLE_CHECKLIST_ITEM_COMMAND` to tick an item (also in a read-only editor) and, with the Markdown extension, `- [ ]` / `- [x]` in, out and while typing. `TOGGLE_LIST_COMMAND` now also takes `"check"`. For a reader without an editor, `getChecklistItems` and `toggleChecklistItem` work on the JSON alone.

## 0.1.0

### Minor Changes

- [#43](https://github.com/losol/scribo/pull/43) [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1) Thanks [@losolio](https://github.com/losolio)! - First release. The clean core of Scribo, on Lexical 0.50.0: the extension contract (Lexical's own extension API), a base extension with paragraphs, text formats and undo, a toolbar whose items are data contributed by extensions, a Markdown extension that collects transformers from extensions, opt-in entries for headings, quotes, lists, links and code blocks, and a small contract for syntax highlighters. It has no React: the React toolbar and placeholder are in `@eventuras/scribo-react`.
