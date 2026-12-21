# @eventuras/los-office

## 0.1.0

### Minor Changes

- [#83](https://github.com/losol/scribo/pull/83) [`878c41f`](https://github.com/losol/scribo/commit/878c41fd48d3b01d2f4409660a2d33559a3efcea) Thanks [@losolio](https://github.com/losolio)! - Los Office, the first release: the built single-page app (notes, and songs with chords over the words) as a package, for a host to serve. It ships `dist/` only, with relative paths and no dependencies; the host finds the folder through `@eventuras/los-office/package.json`, serves `index.html` with the `los-office:*` meta tags and keeps the documents behind an HTTP API. The app moved here from civitas, where it was built into the web.
