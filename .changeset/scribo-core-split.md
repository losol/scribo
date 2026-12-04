---
"@eventuras/scribo-markdown": minor
---

Rebuild the editor on Lexical's extension API, as a preset over the new `@eventuras/scribo-core`. Nothing changes for an app that uses `MarkdownEditor` or `MarkdownInput`: the exports, the props, the Markdown in and out, the class names, the toolbar and the single stylesheet are the same, and Lexical stays at 0.50.0.

- The callout and the schedule item are Lexical extensions (`CalloutExtension`, `ScheduleExtension`) with commands (`INSERT_CALLOUT_COMMAND`, `SET_CALLOUT_TYPE_COMMAND`, `REMOVE_CALLOUT_COMMAND`, `INSERT_SCHEDULE_ITEM_COMMAND`). `calloutPlugin` and `schedulePlugin` are exported from the same subpaths as before.
- A `ScriboPlugin` object still works: an adapter turns it into an extension. It may now also carry an `extension`.
- The deprecated `@lexical/code` and `prismjs` are no longer dependencies. Code blocks come from `@lexical/code-core`, and the toolbar's language list from `@eventuras/scribo-code-prism`; the toolbar state and placeholder come from `@eventuras/scribo-react`. Code is not syntax highlighted, as before.
- The README no longer tells apps to import Prism grammars: Scribo has never highlighted code, and an app could not resolve `prismjs` through Scribo anyway.
- Inserting a callout or schedule item no longer throws when the selection is on the document root, as it is right after a schedule item has been inserted.
