# Scribo

Scribo is an editor kit built on [Lexical](https://lexical.dev/). It comes in two forms:

- **A ready Markdown editor.** `@eventuras/scribo-markdown` is a React component that edits rich text and gives you Markdown.
- **A core with extensions.** `@eventuras/scribo-core` is a set of Lexical extensions to build your own editor from. Other packages add to it: React bindings, a syntax highlighter, songs with chords, written music. The music itself is a package of its own, in plain TypeScript.

The Markdown editor is itself a preset over the core.

![The Markdown editor beside the Markdown it produces](images/markdown-editor.png)

## Packages

| Package | What it is |
| --- | --- |
| [`@eventuras/scribo-markdown`](../packages/scribo-markdown/README.md) | `MarkdownEditor` and `MarkdownInput`, with the callout and schedule plugins. |
| [`@eventuras/scribo-core`](../packages/scribo-core/README.md) | The core: extensions for rich text, a toolbar built from data, Markdown and code blocks. No React. |
| [`@eventuras/scribo-react`](../packages/scribo-react/README.md) | React bindings for the core: a toolbar, a language picker for code blocks and a placeholder. |
| [`@eventuras/scribo-chords`](../packages/scribo-chords/README.md) | Songs with chords, as an extension for the core, with a reader and a play mode. |
| [`@eventuras/scribo-notation`](../packages/scribo-notation/README.md) | Written music: a notation block for the core, and a renderer for React. |
| [`@eventuras/scribo-music-core`](../packages/scribo-music-core/README.md) | The music both build on, in plain TypeScript with no dependencies: a score engine with a short text format and a layout, and a song model with chords and ChordPro. |
| [`@eventuras/scribo-code-prism`](../packages/scribo-code-prism/README.md) | Prism as the syntax highlighter for the core's code blocks. |
| [`@eventuras/scribo-book-core`](../packages/scribo-book-core/README.md) | Books made of pages, photo books first, in plain TypeScript: a model, operations, templates, a layout in millimetres, validation, suggested layouts and a plan for a whole book. Early. |
| [`@eventuras/scribo-book-react`](../packages/scribo-book-react/README.md) | A reader for those books in React: the book as one column, and as pages and spreads. No editor yet. Early. |
| [`@eventuras/scribo-book-pdf`](../packages/scribo-book-pdf/README.md) | A print file for those books: the inside pages and the cover as PDF, with bleed and embedded fonts. Early. |

`@eventuras/scribo` is the old name of `@eventuras/scribo-markdown`. It is deprecated and only re-exports the new package.

Every package pins `lexical` and `@lexical/*` to exactly 0.50.0, the version [Payload CMS](https://github.com/payloadcms/payload/blob/main/packages/richtext-lexical/package.json) uses, so an app that has both gets one Lexical.

## Where to start

- [Getting started](getting-started.md) installs the Markdown editor, and then builds an editor on the core.
- [Writing an extension](guides/writing-an-extension.md) adds a command and a toolbar item of your own.

## Songs with chords

`@eventuras/scribo-chords` shows what an extension can add. This is its song editor, an editor built on the core:

![The song editor, with chords above the lyrics and a chord palette](images/chords-editor.png)

The same song in the reader, shown two semitones up. Transposing changes what is shown, never what is stored:

![The song reader, transposed from G to A](images/chords-reader.png)

Play mode on a phone:

![Play mode on a phone, with large text and autoscroll](images/chords-play.png)

The song in the pictures is made up for the package.

## Written music

`@eventuras/scribo-notation` adds blocks of music, written in a short text format and drawn as a score. A click, or Enter on a selected block, opens the source; Escape draws it again. In Markdown a block is a fenced `notation` block:

![Notation blocks in an editor: a line of rhythm and a melody on the staff](images/notation-editor.png)

Its score engine, in `@eventuras/scribo-music-core`, and `ScoreView` work without an editor too, as a game would use them. The music in the picture is made up for the package.

## Demos

The docs site carries a build of the demos:

- [The Markdown editor](demo/markdown/)
- [The song editor, reader and play mode](demo/chords/)
- [Notation blocks, and a score without an editor](demo/notation/)
- [A book in the reader: pages, one column and the cover sheet](demo/books/)

These links work on the built site only. To run a demo from a checkout, use `pnpm dev` for the Markdown editor, and `pnpm --filter @eventuras/scribo-chords dev`, `pnpm --filter @eventuras/scribo-notation dev` or `pnpm --filter @eventuras/scribo-book-react dev` for the others. The Markdown editor is also at [scribo.losol.no](https://scribo.losol.no/).
