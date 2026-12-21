# @eventuras/scribo-code-prism

## 0.1.2

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-core@0.2.2

## 0.1.1

### Patch Changes

- Updated dependencies [[`3d7de2f`](https://github.com/losol/scribo/commit/3d7de2f8659fa251c8c47f4d1bc25cb33a61ae54)]:
  - @eventuras/scribo-core@0.2.0

## 0.1.0

### Minor Changes

- [#43](https://github.com/losol/scribo/pull/43) [`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1) Thanks [@losolio](https://github.com/losolio)! - First release. Prism as a syntax highlighter for Scribo code blocks, on `@lexical/code-prism` 0.50.0: the language list and alias normalisation for a language picker, with highlighting itself as an option.

### Patch Changes

- Updated dependencies [[`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1)]:
  - @eventuras/scribo-core@0.1.0
