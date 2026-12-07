# @eventuras/scribo-react

## 0.2.2

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-core@0.2.2

## 0.2.1

### Patch Changes

- [#68](https://github.com/losol/scribo/pull/68) [`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636) Thanks [@losolio](https://github.com/losolio)! - Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.
- Updated dependencies [[`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636)]:
  - @eventuras/scribo-core@0.2.1

## 0.2.0

### Minor Changes

- [#64](https://github.com/losol/scribo/pull/64) [`ad5c3c0`](https://github.com/losol/scribo/commit/ad5c3c0fc2ddec585d8b36c5b771c71602a31454) Thanks [@losolio](https://github.com/losolio)! - Add a link editor: `LinkEditor`, with `useLinkEditor` for your own markup and `sanitizeLinkUrl`. With the selection in a link it shows the address, to open, edit or remove. The core's link toolbar item now asks for the address in a labelled field (Enter saves, Escape cancels) instead of linking to the `https://` placeholder, so apps no longer need to hide it. Only `http:`, `https:`, `mailto:` and `tel:` addresses are accepted; `javascript:`, `data:` and the rest are refused. All texts can be replaced through the `labels` prop.

### Patch Changes

- Updated dependencies [[`3d7de2f`](https://github.com/losol/scribo/commit/3d7de2f8659fa251c8c47f4d1bc25cb33a61ae54)]:
  - @eventuras/scribo-core@0.2.0

## 0.1.0

### Minor Changes

- [#43](https://github.com/losol/scribo/pull/43) [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1) Thanks [@losolio](https://github.com/losolio)! - First release. React bindings for `@eventuras/scribo-core`: `Toolbar`, a plain toolbar built from the core's items with a language select in code blocks; `useToolbar` and `useCodeLanguage` for your own markup; and `Placeholder`. Lexical is pinned to 0.50.0, like the core.

### Patch Changes

- Updated dependencies [[`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1)]:
  - @eventuras/scribo-core@0.1.0
