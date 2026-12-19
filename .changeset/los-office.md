---
"@eventuras/los-office": minor
---

Los Office, the first release: the built single-page app (notes, and songs with chords over the words) as a package, for a host to serve. It ships `dist/` only, with relative paths and no dependencies; the host finds the folder through `@eventuras/los-office/package.json`, serves `index.html` with the `los-office:*` meta tags and keeps the documents behind an HTTP API. The app moved here from civitas, where it was built into the web.
