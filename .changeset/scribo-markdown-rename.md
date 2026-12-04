---
"@eventuras/scribo-markdown": minor
"@eventuras/scribo": minor
---

Rename `@eventuras/scribo` to `@eventuras/scribo-markdown`, to tell the Markdown editor apart from the other Scribo packages. The code, the exports, the props and the stylesheet are the same; only the package name changes, in dependencies and imports alike (`@eventuras/scribo-markdown/style.css`, `@eventuras/scribo-markdown/plugins/callout`, `@eventuras/scribo-markdown/plugins/schedule`).

`@eventuras/scribo` is deprecated. It stays on npm as a thin package that re-exports `@eventuras/scribo-markdown` at the same entry points, so existing apps keep working until they switch.

