# @eventuras/scribo-core

The clean core of [Scribo](https://github.com/losol/scribo): a small set of extensions, on [Lexical](https://lexical.dev/)'s extension API, to build an editor from. `@eventuras/scribo-markdown`, the Markdown editor, is a preset over it.

The core holds nothing that belongs to one app and no syntax highlighter. It imports only Lexical: no React, which is in [`@eventuras/scribo-react`](../scribo-react/README.md).

```bash
pnpm add @eventuras/scribo-core
```

Lexical is the app's. The core asks for `lexical` and the `@lexical/*` packages it uses as peer dependencies, in a range: `>=0.50.0 <0.55.0` today, the same for every Scribo package. pnpm and npm install missing peers on their own, at the newest version in the range. To use another, say the version of another Lexical editor in the app, add them yourself, all at that one version: every `@lexical/*` package depends on `lexical` at exactly its own version, and an editor works with one copy of Lexical only.

`@lexical/markdown` is needed only for `./markdown`. It is an optional peer dependency: install it, at the same Lexical version, if you import that entry.

## The contract

An extension for Scribo is a Lexical extension, made with Lexical's own `defineExtension`. The core re-exports that API (`defineExtension`, `configExtension`, `declarePeerDependency`, `buildEditorFromExtensions`, …) and adds two shared extensions that other extensions contribute to:

- **`ToolbarExtension`** collects toolbar items.
- **`MarkdownExtension`** (in `./markdown`) collects Markdown transformers.

An extension contributes as a _peer dependency_, by name, with configuration that the shared extension merges. If the editor is built without the shared extension, the contribution is dropped, so an extension does not force a toolbar or Markdown on an app.

```ts
import {
  declarePeerDependency,
  defineExtension,
  MARKDOWN_EXTENSION_NAME,
  toolbarItem,
  toolbarItems,
} from "@eventuras/scribo-core";
import { COMMAND_PRIORITY_EDITOR, createCommand } from "lexical";
// A type-only import: this file does not load @lexical/markdown.
import type { MarkdownExtension } from "@eventuras/scribo-core/markdown";

export const INSERT_THING_COMMAND = createCommand<void>("INSERT_THING_COMMAND");

export const ThingExtension = defineExtension({
  name: "my-app/Thing",
  nodes: [ThingNode],
  peerDependencies: [
    toolbarItems(
      toolbarItem({
        id: "thing",
        group: "insert",
        label: "Thing",
        icon: "thing",
        command: INSERT_THING_COMMAND,
      }),
    ),
    declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
      transformers: [THING_TRANSFORMER],
    }),
  ],
  register: (editor) =>
    editor.registerCommand(
      INSERT_THING_COMMAND,
      $insertThing,
      COMMAND_PRIORITY_EDITOR,
    ),
});
```

Contributions are merged in the order the extensions are built, which is the order of the `dependencies` they are listed in.

## Entries

| Entry                                 | Holds                                                                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@eventuras/scribo-core`              | The contract, `BaseExtension` (paragraphs, bold, italic, strikethrough, inline code, undo), `ToolbarExtension`, `exportJSON` / `importJSON`, `emptyDocument`, `getChecklistItems` / `toggleChecklistItem`. |
| `@eventuras/scribo-core/markdown`     | `MarkdownExtension`, `importMarkdown` / `exportMarkdown` and their `$` forms.                                                                |
| `@eventuras/scribo-core/extensions/*` | Opt-in entries over Lexical's own packages: `heading`, `quote`, `list`, `checklist`, `link`, `code`. Each adds its command and toolbar items.             |

An editor without a DOM, for a server or a test, is `buildEditorFromExtensions(extension)`.

## JSON

`exportJSON(editor)` gives the document as Lexical JSON and `importJSON(editor, json)` replaces it, from an object or a string. The two round-trip.

An editor that never had content exports an empty root. `importJSON` takes that too, as one empty paragraph in that root, keeping the root's format, direction and indent. So the export of a new editor comes back as `emptyDocument()`, not as the same empty root: Lexical cannot hold an empty root once it has had content, and undo would fail on it. JSON that cannot be parsed, such as a node type the editor does not know, is refused as before and leaves the document alone.

`emptyDocument()` is the JSON of a new document, one empty paragraph. Use it as the content of a new note.

## Toolbar

A toolbar item is data. It names a command and holds no reference to the editor:

```ts
interface ToolbarItem<Payload> {
  id: string;
  group: string; // "history", "block", "format", "insert", or your own
  order?: number;
  label: string;
  icon?: string;
  command: LexicalCommand<Payload>;
  payload?: Payload;
  $isActive?: () => boolean;
  $isEnabled?: () => boolean;
}
```

`getToolbarItems(editor)` returns the items sorted by group, then `order`, then the order they were contributed in. `readToolbarState(editor)` adds whether each is active and enabled, and `runToolbarItem(editor, item)` dispatches its command. Configure the toolbar with `configExtension(ToolbarExtension, { hidden: ["strikethrough"], groups: [...] })`.

In React, `<Toolbar />` from `@eventuras/scribo-react` renders plain buttons with `scribo-` class names and no CSS. For your own markup, its `useToolbar()` returns the items with their live state and a `run` function.

## Markdown

`MarkdownExtension` uses the transformers that extensions contribute, followed by Lexical's stock transformers for the text formats and for each of the opt-in entries the editor has loaded. So an editor with only `BaseExtension` and `HeadingExtension` reads `# Title` as a heading and leaves `> quote` as text. Contributed transformers come first and can override the stock ones.

Markdown shortcuts while typing are on by default (`shortcuts: false` turns them off).

## Checklists

`@eventuras/scribo-core/extensions/checklist` gives checklists on Lexical's own check list. `ChecklistExtension` brings the lists entry with it and adds:

- a toolbar item, `check` (icon name `check-list`), which runs `TOGGLE_LIST_COMMAND` with `"check"`. Without the checklist entry that payload does nothing, also on a checklist that came in as JSON;
- `TOGGLE_CHECKLIST_ITEM_COMMAND`, which ticks or unticks the item with a node key, or the item the selection is in when dispatched with `undefined`. It also works in a read-only editor, where Lexical ignores a click on an item;
- with `MarkdownExtension`, `- [ ]` and `- [x]` in and out, and the same while typing: `[ ] ` at the start of a paragraph, or after the `- ` that has already made a bullet list. Only typing the closing space does it: a pasted marker, or one in inline code, stays text. Without the checklist entry that syntax stays a bullet with the brackets as text.

Lexical draws no checkbox. It marks the items with the theme classes `list.checklist`, `list.listitemChecked` and `list.listitemUnchecked`, and toggles on a click in the item's leading edge, so the renderer's stylesheet has to draw the box there.

A reader that shows a note without an editor ticks items on the JSON:

```ts
import { getChecklistItems, toggleChecklistItem } from "@eventuras/scribo-core";

getChecklistItems(json); // [{ index: 0, checked: false, text: "milk" }, …]
const next = toggleChecklistItem(json, 0); // or (json, 0, true) to set it
```

`index` counts the checklist items of the whole document in order, nested ones included. The input is not changed, and a document with no such item comes back as it is. `src/checklist-json.ts` imports only types, so a bundler can keep Lexical out of a reader that uses just these two.

## Code blocks and highlighters

`@eventuras/scribo-core/extensions/code` gives code blocks on `@lexical/code-core`, with the ``` fence in Markdown. Without a highlighter they are plain, and there is no language to pick.

A highlighter is an object from another package:

```ts
interface CodeHighlighter {
  name: string;
  /** The Lexical extension that colours the code. Loaded only when highlighting is asked for. */
  extension?: AnyLexicalExtensionArgument;
  /** The languages for a picker, as [value, label] pairs. */
  languages: ReadonlyArray<readonly [value: string, label: string]>;
  normalizeLanguage?: (language: string) => string;
  /** The specifier of a stylesheet to import, when the highlighter ships one. */
  stylesheet?: string;
}
```

```ts
import { codeBlocks } from "@eventuras/scribo-core/extensions/code";

dependencies: [
  ...codeBlocks(), // plain
  ...codeBlocks({ highlighter }), // a language picker, plain code
  ...codeBlocks({ highlighter, highlight: true }), // coloured code
];
```

`@eventuras/scribo-code-prism` is the Prism highlighter. Another one, such as Shiki over `@lexical/code-shiki`, is the same few lines.

## Not here yet

A JSON `ScriboEditor` component, the document envelope with migrations and collaborative editing are planned for later steps.

## License

MIT
