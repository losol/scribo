# @eventuras/scribo

## 0.11.3

### Patch Changes

- [#73](https://github.com/losol/scribo/pull/73) [`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc) Thanks [@losolio](https://github.com/losolio)! - **Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
- Updated dependencies [[`0284f37`](https://github.com/losol/scribo/commit/0284f374522e4301697d826782d2c13b3bdcdfdc)]:
  - @eventuras/scribo-markdown@0.11.3

## 0.11.2

### Patch Changes

- Updated dependencies [[`c65ba90`](https://github.com/losol/scribo/commit/c65ba909073f7b2ff414c09291ae2e3531c68636)]:
  - @eventuras/scribo-markdown@0.11.2

## 0.11.1

### Patch Changes

- Updated dependencies [[`ab371cc`](https://github.com/losol/scribo/commit/ab371cc754bd8a1945d340499fafee8ef5c8b82a), [`361342d`](https://github.com/losol/scribo/commit/361342d651325b7f744b69ea61f8e10d7f11dc0b)]:
  - @eventuras/scribo-markdown@0.11.1

## 0.11.0

### Minor Changes

- [#46](https://github.com/losol/scribo/pull/46) [`73f9e7d`](https://github.com/losol/scribo/commit/73f9e7d93ec6c29ce7dc04b38abe328c25609d65) Thanks [@losolio](https://github.com/losolio)! - Rename `@eventuras/scribo` to `@eventuras/scribo-markdown`, to tell the Markdown editor apart from the other Scribo packages. The code, the exports, the props and the stylesheet are the same; only the package name changes, in dependencies and imports alike (`@eventuras/scribo-markdown/style.css`, `@eventuras/scribo-markdown/plugins/callout`, `@eventuras/scribo-markdown/plugins/schedule`).
  
  `@eventuras/scribo` is deprecated. It stays on npm as a thin package that re-exports `@eventuras/scribo-markdown` at the same entry points, so existing apps keep working until they switch.

### Patch Changes

- Updated dependencies [[`40b5f03`](https://github.com/losol/scribo/commit/40b5f0363de6d3015275415eddda23ed49f261d1), [`73f9e7d`](https://github.com/losol/scribo/commit/73f9e7d93ec6c29ce7dc04b38abe328c25609d65)]:
  - @eventuras/scribo-markdown@0.11.0

From 0.11.0 this package is deprecated and only re-exports `@eventuras/scribo-markdown`. The editor's changelog continues in [`packages/scribo-markdown/CHANGELOG.md`](https://github.com/losol/scribo/blob/main/packages/scribo-markdown/CHANGELOG.md), with the entries from before the rename.
