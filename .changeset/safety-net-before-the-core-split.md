---
"@eventuras/scribo": patch
---

Make the "Bullet List" and "Numbered List" items in the toolbar's block type menu work. They did nothing before, because the editor never mounted Lexical's list plugin; lists could only be made by typing `- ` or `1. `. With the plugin in place, pressing Enter in an empty list item now leaves the list instead of adding another item.

Remove dead weight. The editor no longer registers the table, hashtag, mark and overflow nodes: nothing could create them from Markdown or from the toolbar, and their theme classes and CSS rules are gone with them. The `yjs`, `@lexical/table`, `@lexical/hashtag`, `@lexical/mark` and `@lexical/overflow` dependencies are dropped, and so is an unused copy of Lexical's history plugin. Markdown in and out is unchanged. The one visible difference is that an HTML table pasted into the editor now arrives as plain paragraphs rather than as a table that could not be saved as Markdown.

Add tests that record what the editor does today: the Markdown round trip for every supported construct, with the callout and schedule plugins, the toolbar, and `MarkdownInput` in a form. They are the safety net for rebuilding the editor on Lexical's extension API.

Correct the README: the `MarkdownEditor` prop is `initialMarkdown`, not `defaultValue`, and the Lexical packages are regular dependencies, not peer dependencies.
