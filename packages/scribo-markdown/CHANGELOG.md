# @eventuras/scribo-markdown

Until 0.11.0 this package was published as `@eventuras/scribo`. The entries below 0.11.0 are from that name.

## 0.11.3

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-code-prism@0.1.2
  - @eventuras/scribo-core@0.2.2
  - @eventuras/scribo-react@0.2.2

## 0.11.2

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, `MarkdownEditor`, `MarkdownInput` and the exports of the two plugin entries came through as `any` for them.
  
  The TypeScript source this package ships imports its own files with `.js` too, for a `.ts` or `.tsx` module. A bundler that builds TypeScript, such as Vite or esbuild, resolves `./MarkdownEditor.js` to `MarkdownEditor.tsx`; with webpack, that takes `resolve.extensionAlias`.
- Updated dependencies [[`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636), [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636)]:
  - @eventuras/scribo-core@0.2.1
  - @eventuras/scribo-react@0.2.1

## 0.11.1

### Patch Changes

- [#63](https://github.com/losol/scribo/pull/63) [`ab371cc`](https://github.com/losol/scribo/commit/ab371cc754bd8a1945d340499fafee8ef5c8b82a) Thanks [@losolio](https://github.com/losolio)! - Keyboard, accessibility and link fixes in the Markdown editor.
  
  - The toolbar's menus work without a mouse: Arrow Down and Arrow Up open a menu from its button and wrap around inside it, Home and End go to the first and last item, and focus returns to the button when the menu closes, also after choosing an item. The menu has the `menu` and `menuitem` roles, and its button says whether it is open.
  - The link editor's edit, remove, save and cancel controls are real `<button>` elements with names, so they can be reached and used from the keyboard. They keep their class names, but CSS that selects them as `div.link-edit` and so on has to drop the `div`.
  - A schedule item can be reordered from the keyboard, with Arrow Up and Arrow Down on its handle.
  - Tooltips show Command shortcuts on Apple platforms and Ctrl shortcuts elsewhere. The platform was hardcoded to "not Apple".
  - URLs fail closed. Only complete `http:`, `https:`, `mailto:`, `tel:` and `sms:` URLs become links from the link editor or from a pasted URL; `javascript:` URLs and text that merely contains a URL were accepted before. `www.example.com` in the link editor is saved as `https://www.example.com`. An invalid URL leaves the link as it was and the link editor open, with the field marked invalid.
  - Ctrl+click or Command+click on a link only opens a supported URL, and opens it with `noopener`. It passed any URL to `window.open` before.
  - Leaving the link editor, by saving, cancelling or Escape, returns focus to the editor at the link.

- [#49](https://github.com/losol/scribo/pull/49) [`361342d`](https://github.com/losol/scribo/commit/361342d651325b7f744b69ea61f8e10d7f11dc0b) Thanks [@losolio](https://github.com/losolio)! - The README's links to the other packages and to `RELEASE.md` are full GitHub URLs. They were relative to the repository root, so they were broken on npm, where the README is shown from the package folder.
- Updated dependencies [[`3d7de2f`](https://github.com/losol/scribo/commit/3d7de2f8659fa251c8c47f4d1bc25cb33a61ae54), [`ad5c3c0`](https://github.com/losol/scribo/commit/ad5c3c0fc2ddec585d8b36c5b771c71602a31454)]:
  - @eventuras/scribo-core@0.2.0
  - @eventuras/scribo-react@0.2.0
  - @eventuras/scribo-code-prism@0.1.1

## 0.11.0

### Minor Changes

- [#43](https://github.com/losol/scribo/pull/43) [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1) Thanks [@losolio](https://github.com/losolio)! - Rebuild the editor on Lexical's extension API, as a preset over the new `@eventuras/scribo-core`. Nothing changes for an app that uses `MarkdownEditor` or `MarkdownInput`: the exports, the props, the Markdown in and out, the class names, the toolbar and the single stylesheet are the same, and Lexical stays at 0.50.0.
  
  - The callout and the schedule item are Lexical extensions (`CalloutExtension`, `ScheduleExtension`) with commands (`INSERT_CALLOUT_COMMAND`, `SET_CALLOUT_TYPE_COMMAND`, `REMOVE_CALLOUT_COMMAND`, `INSERT_SCHEDULE_ITEM_COMMAND`). `calloutPlugin` and `schedulePlugin` are exported from the same subpaths as before.
  - A `ScriboPlugin` object still works: an adapter turns it into an extension. It may now also carry an `extension`.
  - The deprecated `@lexical/code` and `prismjs` are no longer dependencies. Code blocks come from `@lexical/code-core`, and the toolbar's language list from `@eventuras/scribo-code-prism`; the toolbar state and placeholder come from `@eventuras/scribo-react`. Code is not syntax highlighted, as before.
  - The README no longer tells apps to import Prism grammars: Scribo has never highlighted code, and an app could not resolve `prismjs` through Scribo anyway.
  - Inserting a callout or schedule item no longer throws when the selection is on the document root, as it is right after a schedule item has been inserted.

- [#46](https://github.com/losol/scribo/pull/46) [`73f9e7d`](https://github.com/losol/scribo/commit/73f9e7d93ec6c29ce7dc04b38abe328c25609d65) Thanks [@losolio](https://github.com/losolio)! - Rename `@eventuras/scribo` to `@eventuras/scribo-markdown`, to tell the Markdown editor apart from the other Scribo packages. The code, the exports, the props and the stylesheet are the same; only the package name changes, in dependencies and imports alike (`@eventuras/scribo-markdown/style.css`, `@eventuras/scribo-markdown/plugins/callout`, `@eventuras/scribo-markdown/plugins/schedule`).
  
  `@eventuras/scribo` is deprecated. It stays on npm as a thin package that re-exports `@eventuras/scribo-markdown` at the same entry points, so existing apps keep working until they switch.

### Patch Changes

- Updated dependencies [[`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1), [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1), [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1)]:
  - @eventuras/scribo-code-prism@0.1.0
  - @eventuras/scribo-core@0.1.0
  - @eventuras/scribo-react@0.1.0

## 0.10.8

### Patch Changes

- [#41](https://github.com/losol/scribo/pull/41) [`fe49e47`](https://github.com/losol/scribo/commit/fe49e47095cd0f7746b872e046d2ac17866233ca) Thanks [@losolio](https://github.com/losolio)! - Make the "Bullet List" and "Numbered List" items in the toolbar's block type menu work. They did nothing before, because the editor never mounted Lexical's list plugin; lists could only be made by typing `- ` or `1. `. With the plugin in place, pressing Enter in an empty list item now leaves the list instead of adding another item.
  
  Remove dead weight. The editor no longer registers the table, hashtag, mark and overflow nodes: nothing could create them from Markdown or from the toolbar, and their theme classes and CSS rules are gone with them. The `@lexical/table`, `@lexical/hashtag`, `@lexical/mark` and `@lexical/overflow` dependencies are dropped, and so is an unused copy of Lexical's history plugin. Markdown in and out is unchanged. The one visible difference is that an HTML table pasted into the editor now arrives as plain paragraphs rather than as a table that could not be saved as Markdown.
  
  Add tests that record what the editor does today: the Markdown round trip for every supported construct, with the callout and schedule plugins, the toolbar, and `MarkdownInput` in a form. They are the safety net for rebuilding the editor on Lexical's extension API.
  
  Correct the README: the `MarkdownEditor` prop is `initialMarkdown`, not `defaultValue`, and the Lexical packages are regular dependencies, not peer dependencies.

## 0.10.7

### Patch Changes

- [#8](https://github.com/losol/scribo/pull/8) [`386a7d0`](https://github.com/losol/scribo/commit/386a7d084548f137df97ae80256a1d10e6b2b8ea) Thanks [@losolio](https://github.com/losolio)! - Fix schedule item handling for trailing whitespace in time values. The editor now trims time strings before storing them, exported markdown removes extra whitespace around the time, and legacy schedule entries with a space before the closing `**` are still parsed correctly.

- [#9](https://github.com/losol/scribo/pull/9) [`5e015c5`](https://github.com/losol/scribo/commit/5e015c5c9bd6a1499c198ac2968cbe108abaa4b8) Thanks [@losolio](https://github.com/losolio)! - fix: trim spaces

## 0.10.6

### Patch Changes

- a6df556: The markdown editor's stylesheet no longer styles bare `ul` and `pre` elements globally — the rules are scoped to the editor. Unscoped, they overrode the design system's list reset on any page that loaded the editor, which is why the admin sidebar grew bullet points and indentation on event pages.

## 0.10.5

### Patch Changes

- 4da06c8: Consume the shared foundation packages (`eslint-config`, `typescript-config`, `vite-config`, `logger`, `core`, `core-nextjs`, `app-config`) from npm — they are maintained in the origo repo now; the workspace copies are removed

## 0.10.4

### Patch Changes

- cf7a1a5: Fix Lexical error #53 ("Can't replace root node") when importing markdown containing a GitHub callout (`> [!NOTE]` etc.).

  `CalloutTransformer.replace` called `parentNode.replace(calloutNode)` on the import path, but `@lexical/markdown` passes the actual `RootNode` as `parentNode` during `$convertFromMarkdownString`, and `RootNode.replace` always throws. Use `parentNode.append` on the import path (mirroring Lexical's own `CODE` transformer) and keep `parentNode.replace` for the keyboard-shortcut path where `parentNode` is a `ParagraphNode`.

  Also harden `MarkdownEditor`'s `editorState` initializer: catch parse failures and fall back to inserting the raw markdown as plain text instead of letting the throw propagate up through the React render and tear down the surrounding tree.

## 0.10.3

### Patch Changes

- a29b507: Stop bundling runtime dependencies into published library output, and stop minifying.

  The vanilla/react/next library presets used to inline every transitive dep (e.g. `oauth4webapi` was bundled into `@eventuras/fides-auth`) and minify class/function names. Two consequences:
  - **`instanceof` failed across module boundaries.** A consumer importing `ResponseBodyError` from `openid-client` got a different class than the one a library threw, because the library carried its own bundled+renamed copy.
  - **Stack traces were unreadable** — minified names like `j` instead of `ResponseBodyError`.

  The presets now:
  - Auto-externalize every entry in the consumer's `dependencies`, `peerDependencies`, and `optionalDependencies` (plus `node:*` built-ins).
  - Set `build.minify: false` (libraries should not minify — consumers minify their own bundle).
  - Emit sourcemaps so consumer stack traces map back to original sources.

  No API changes — all affected packages are bumped `patch`. The only observable effect is leaner, more debuggable output: deps are required at install time (already the case via each lib's `dependencies`) instead of duplicated inside the bundle.

## 0.10.2

### Patch Changes

- 7c9fe79: chore: update dependencies

## 0.10.1

### Patch Changes

- e073558: Rename component exports that shadow built-in globals (Error → ErrorBlock/FieldError, Number → NumberField), remove identical sub-expressions in Link, and fix duplicate CSS properties with missing font fallback

## 0.10.0

### Minor Changes

- ed973fc: ### Callout plugin
  - Add `@eventuras/scribo/plugins/callout` — callout blocks with rich text content (NOTE, TIP, IMPORTANT, WARNING, CAUTION)
  - CalloutNode is an ElementNode — supports full rich text editing (bold, italic, links, lists) inside the callout
  - Type selector and remove button rendered directly in callout DOM
  - Serializes to GitHub-flavored alert syntax: `> [!NOTE]\n> content`
  - Add `editorPlugins` to `ScriboPlugin` interface for React plugin components
  - Add `exportDOM`/`importDOM` for copy/paste support

### Patch Changes

- ed973fc: ### Bug fixes
  - Fix `JSX.Element` → `ReactElement` in DecoratorNode types for valid TypeScript declarations
  - Add `importDOM` to `ScheduleItemNode` for copy/paste support

## 0.9.0

### Minor Changes

- e981f9d: ### Plugin system
  - Add `ScriboPlugin` interface for extending the editor with custom nodes, transformers, and toolbar buttons
  - `MarkdownEditor` and `MarkdownInput` accept a `plugins` prop
  - Plugin toolbar buttons render as dedicated buttons in the toolbar (not in the dropdown)
  - Export `ScriboPlugin` and `ScriboToolbarButton` types

  ### Schedule plugin
  - Add `@eventuras/scribo/plugins/schedule` — opt-in plugin for structured schedule/program editing
  - Schedule items render as inline-editable rows with time, title, speaker, and description fields
  - Serializes to `- **09:00–10:00** Title | Speaker | Description` markdown (compatible with remarkSchedule)

## 0.8.4

### Patch Changes

- e6d002d: ### Fix: Event description 300 character limit validation (#690)
  - Validate markdown length (not plain text) in MarkdownInput, since markdown is what gets stored
  - Block form submission via react-hook-form when description exceeds 300 characters
  - Add `[StringLength(300)]` to API EventFormDto for a clear 400 response instead of 500
  - Migrate scribo eslint config to flat config format

## 0.8.3

### Patch Changes

- 4a6097f: Enhanced dark mode support across UI components.

## 0.8.2

### Patch Changes

- chore: update deps

## 0.8.1

### Patch Changes

- chore: update dependencies across frontend packages

## 0.8.0

### Minor Changes

### 🧱 Features

- feat(scribo): auto heigh expanding (6ca2322) [@eventuras/scribo]

### 🐞 Bug Fixes

- fix(scribo): import MarkdownEditor.css for styling (d1eec7a) [@eventuras/scribo]
- fix(scribo): disable swc in scribo (ebce6db) [@eventuras/scribo]

### ♻️ Refactoring

- refactor(scribo): merge markdowninput into scribo with flexible styling (373587e) [@eventuras/scribo]

### 🧹 Maintenance

- chore(scribo): externalize Lexical packages in build configuration (7c7caaf) [@eventuras/scribo]
- chore(convertoapi,docsite,web,markdown,scribo,sdk): upgrade deps (b2de638) [@eventuras/scribo]

### ⚙️ CI/CD

- ci(scribo): implement automated release workflow for Scribo (36d6ba1) [@eventuras/scribo]

## 0.7.1

### Patch Changes

- - chore(convertoapi,docsite,web,markdown,scribo,sdk): upgrade deps (51e931b) [@eventuras/scribo]

## 0.7.0

### Minor Changes

- ## Initial history (pre-Changesets)
  - chore(scribo): upgrade lexical (f78dfa1)
  - chore(scribo): update packages (3475e0f)
  - feat(scribo): use readme as default content of editor page (428fc2b)
  - fix(scribo): add dependency (101954b)
  - feat(scribo): cache npm files for scribo build (a065b61)
  - feat(scribo): add undo/redo to markdown editor (b2482cc)
  - feat(scribo): adds links and link editing to editor (afe159d)
  - feat(scribo): set up scribo demo site (a467bc2)
