# @eventuras/scribo-react

React bindings for [`@eventuras/scribo-core`](https://github.com/losol/scribo/tree/main/packages/scribo-core). The core itself has no React; this package renders what it describes.

```bash
pnpm add @eventuras/scribo-core @eventuras/scribo-react @lexical/react react react-dom
```

Like the core, it asks the app for Lexical as peer dependencies, in the core's range (`>=0.50.0 <0.55.0` today). Install `@lexical/react` at the version of the rest of Lexical in the app: see [the core](../scribo-core/README.md).

## Use

Mount an editor built from the core's extensions with Lexical's `LexicalExtensionComposer`, and put the bindings inside it:

```tsx
import {
  BaseExtension,
  ToolbarExtension,
  defineExtension,
} from "@eventuras/scribo-core";
import { HeadingExtension } from "@eventuras/scribo-core/extensions/heading";
import { Placeholder, Toolbar } from "@eventuras/scribo-react";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";

const editor = defineExtension({
  name: "my-editor",
  dependencies: [BaseExtension, HeadingExtension, ToolbarExtension],
});

<LexicalExtensionComposer extension={editor}>
  <Toolbar />
  <Placeholder>Write something…</Placeholder>
</LexicalExtensionComposer>;
```

| Export            | What it is                                                                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `Toolbar`         | Plain buttons for the core's toolbar items, grouped, with a language select in a code block. `scribo-` class names and no CSS.            |
| `useToolbar`      | The items with their live state (`active`, `enabled`) and a `run` function, for your own markup. `groupToolbarEntries` groups them.       |
| `useCodeLanguage` | The language picker for the selected code block, or `null` outside one or without a highlighter. Includes whether the editor is editable. |
| `LinkEditor`      | Shows the address of the selected link, to open, edit or remove, and asks for the address when the core's link item is used. See below.  |
| `useLinkEditor`   | The link at the selection (`url`, `editing`, `editable`) with `edit`, `save`, `cancel` and `remove`, for your own markup.                 |
| `sanitizeLinkUrl` | The address to store for what someone typed, or `null` when it is not allowed.                                                            |
| `Placeholder`     | Shows its children while the editor is empty. `useCanShowPlaceholder` gives the same as a boolean.                                        |

Disabled items cannot be run: `Toolbar` disables them, and the core's `runToolbarItem` refuses them too.

## Links

Add `LinksExtension` from `@eventuras/scribo-core/extensions/link` to the editor and put `LinkEditor` inside the composer:

```tsx
import { LinkEditor, Toolbar } from "@eventuras/scribo-react";

<LexicalExtensionComposer extension={editor}>
  <Toolbar />
  <LinkEditor labels={{ url: "Lenkeadresse", save: "Lagre", cancel: "Avbryt" }} />
</LexicalExtensionComposer>;
```

- With the selection in a link it shows the address, as a link that opens in a new tab, and buttons to edit and remove it. It takes no focus while you write.
- The link item of the toolbar, or the edit button, turns it into a labelled address field with the focus in it. Enter or the save button saves, Escape or the cancel button cancels, and the focus goes back to the text with the selection as it was. With nothing selected, the address is inserted as the link's text.
- While `LinkEditor` (or `useLinkEditor`) is mounted, the toolbar's link item asks for the address. It no longer links to the core's `defaultUrl` placeholder, and on an existing link it edits the address instead of removing the link.
- It is not a `<form>`, so it can sit inside your own form: Enter and the save button never submit that.
- It renders nothing otherwise, ships no CSS and does not position itself: place it with CSS, by the `scribo-link-editor` class names and `data-mode="view"` or `"edit"`. In a read-only editor it only shows the address.

Every text can be replaced through `labels`; those left out stay English (`DEFAULT_LINK_EDITOR_LABELS`): `title`, `url`, `save`, `cancel`, `edit`, `remove`, `open` and `invalid`.

Addresses fail closed. `sanitizeLinkUrl` only lets `http:`, `https:`, `mailto:` and `tel:` through. Every other scheme (`javascript:`, `data:`, `file:` …), relative addresses and anything with whitespace or control characters in it are refused, and the field says so. An address typed without a scheme is completed: `example.com/page` becomes `https://example.com/page` and `kari@example.com` becomes `mailto:kari@example.com`. A `validateUrl` configured on Lexical's `LinkExtension` is respected on top of this. An address already in the document that does not pass is shown as text, never as a link to click.
