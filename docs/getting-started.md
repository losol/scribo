# Getting started

There are two ways in. Take the Markdown editor if you want a finished component. Build on the core if you want to choose what the editor can do, or add to it.

## The Markdown editor

```bash
pnpm add @eventuras/scribo-markdown react react-dom
```

React is the only peer dependency. Lexical and the Scribo packages the editor is built from come with it.

Import the stylesheet once, and render the editor:

```tsx
import "@eventuras/scribo-markdown/style.css";
import { MarkdownEditor } from "@eventuras/scribo-markdown";

function Notes() {
  return (
    <MarkdownEditor
      initialMarkdown="# Hello"
      placeholder="Write something…"
      onChange={(markdown) => console.log(markdown)}
    />
  );
}
```

`onChange` is called with the document as Markdown. `initialMarkdown` is read on the first render only: the editor is made once, and later changes to the prop do not reach it.

In a native HTML form, use `MarkdownInput`. It keeps the Markdown in a hidden input, so it is submitted with the form under its `name`:

```tsx
import { MarkdownInput } from "@eventuras/scribo-markdown";

<form>
  <MarkdownInput name="description" label="Description" defaultValue="# Hello" maxLength={500} />
  <button type="submit">Save</button>
</form>;
```

Callouts and schedules are plugins, passed in the `plugins` prop. The [package page](../packages/scribo-markdown/README.md#plugins) has them, and the rest of the props.

## An editor on the core

The core is a set of Lexical extensions. You name the ones you want as the `dependencies` of an extension of your own, and mount that with Lexical's `LexicalExtensionComposer`.

```bash
pnpm add @eventuras/scribo-core @eventuras/scribo-react @lexical/react @lexical/markdown react react-dom
```

`@lexical/markdown` is needed only by the core's `./markdown` entry. The Scribo packages ask for Lexical as peer dependencies, in the range `>=0.50.0 <0.55.0`, and pnpm and npm install the rest of it on their own. Keep every `lexical` and `@lexical/*` package at one version: each `@lexical/*` package depends on `lexical` at exactly its own version, and an editor works with one copy of Lexical only.

```tsx
import { BaseExtension, ToolbarExtension, defineExtension } from "@eventuras/scribo-core";
import { HeadingExtension } from "@eventuras/scribo-core/extensions/heading";
import { ListsExtension } from "@eventuras/scribo-core/extensions/list";
import { MarkdownExtension } from "@eventuras/scribo-core/markdown";
import { Placeholder, Toolbar } from "@eventuras/scribo-react";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";

const editor = defineExtension({
  name: "my-editor",
  dependencies: [BaseExtension, HeadingExtension, ListsExtension, ToolbarExtension, MarkdownExtension],
});

export function Editor() {
  return (
    <LexicalExtensionComposer extension={editor}>
      <Toolbar />
      <Placeholder>Write something…</Placeholder>
    </LexicalExtensionComposer>
  );
}
```

- `BaseExtension` gives paragraphs, bold, italic, strikethrough, inline code and undo.
- The entries under `@eventuras/scribo-core/extensions/*` are opt-in: `heading`, `quote`, `list`, `link` and `code`. Each adds its command and its toolbar items.
- `ToolbarExtension` collects the toolbar items, and `Toolbar` from `@eventuras/scribo-react` renders them as plain buttons with `scribo-` class names. It ships no CSS, so the styling is yours.
- `MarkdownExtension` reads and writes Markdown for the extensions the editor has loaded, and turns Markdown typed in the editor into formatting.

To get the document out, use `exportMarkdown(editor)` and `importMarkdown(editor, markdown)` from `@eventuras/scribo-core/markdown`, or `exportJSON(editor)` and `importJSON(editor, json)` from `@eventuras/scribo-core`. The [core's page](../packages/scribo-core/README.md) describes the toolbar and Markdown in full, and the [React bindings' page](../packages/scribo-react/README.md) lists the hooks for a toolbar with your own markup.

## Adding an extension: chords

An extension from another package goes in the same list. `@eventuras/scribo-chords` adds songs with chords:

```bash
pnpm add @eventuras/scribo-chords
```

```tsx
import "@eventuras/scribo-chords/style.css";
import { ChordsExtension } from "@eventuras/scribo-chords";
import { ChordsReactExtension } from "@eventuras/scribo-chords/react";

const editor = defineExtension({
  name: "my-editor",
  dependencies: [
    BaseExtension,
    HeadingExtension,
    ChordsExtension,
    ChordsReactExtension,
    ToolbarExtension,
    MarkdownExtension,
  ],
});
```

Nothing else changes. `ChordsExtension` contributes its toolbar items and its Markdown transformer by itself: the toolbar gets an item that inserts a song, typing `[Am]` in a song line makes a chord, and in Markdown a song is a fenced `chordpro` block. `ChordsReactExtension` draws the chords as chips.

For an editor where the whole document is one song, use `SongDocumentExtension` in place of `ChordsExtension`. That is what the song editor below is built from:

![The song editor, with the chord and section items in the core's toolbar](images/chords-editor.png)

The [chords page](../packages/scribo-chords/README.md) covers the reader, play mode and transposing. The song model itself, with ChordPro and transposing in plain TypeScript, is in [`@eventuras/scribo-music-core`](../packages/scribo-music-core/README.md), which needs no editor.

Written music is added the same way, with `@eventuras/scribo-notation`:

```tsx
import "@eventuras/scribo-notation/style.css";
import { NotationReactExtension } from "@eventuras/scribo-notation/react";

// In the list of dependencies:
NotationReactExtension,
```

The toolbar gets an item that inserts a block of music, and in Markdown a block is a fenced `notation` block. The [notation page](../packages/scribo-notation/README.md) covers the block and `ScoreView`, which draws music without an editor; the text format and the layout are in [`@eventuras/scribo-music-core`](../packages/scribo-music-core/README.md).

To make an extension of your own, see [Writing an extension](guides/writing-an-extension.md).

## Without React, or without a DOM

The core imports only Lexical. `buildEditorFromExtensions(extension)` from `@eventuras/scribo-core` gives an editor with no DOM, for a server, a migration or a test:

```ts
import { BaseExtension, buildEditorFromExtensions, defineExtension } from "@eventuras/scribo-core";
import { MarkdownExtension, exportMarkdown, importMarkdown } from "@eventuras/scribo-core/markdown";

const editor = buildEditorFromExtensions(
  defineExtension({ name: "convert", dependencies: [BaseExtension, MarkdownExtension] }),
);

importMarkdown(editor, "Some **bold** text");
exportMarkdown(editor);
```
