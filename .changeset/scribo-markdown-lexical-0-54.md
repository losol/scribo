---
"@eventuras/scribo-markdown": minor
---

**On Lexical 0.54.0, which escapes text that would read back as syntax.** The editor depends on exactly 0.54.0 of every Lexical package its building blocks ask for, and no longer follows the version Payload CMS uses.

Markdown the editor has no node for, such as HTML, footnotes and reference links, is kept as text, as before, and is now exported so that it reads back as text:

- a `<` that would start a tag is written `&#60;`: `A <b>tag</b>` comes back as `A &#60;b>tag&#60;/b>`, and renders as typed, not as HTML;
- a `]` that would make text into a task list item or a link reference definition is written `&#93;`: `- [ ] todo` in a bullet comes back as `- [ &#93; todo`, and `[^1]: Note` as `[^1&#93;: Note`.

Stored Markdown with such text is rewritten this way the first time it is saved from the editor. Code blocks keep their Markdown; in the editor, each line of a block is now a text node of its own.
