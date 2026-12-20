# Scribo markdown editor

Markdown editor built on [Lexical framework](https://lexical.dev/). Intended to be used as part of eventuras, but also packed as a standalone component. Scribo is a WYSIWYG editor with markdown export.

The editor should provide simple and intuitive editing of markdown text, with a focus on the most common use cases.

Test the [scribo editor online demo](https://scribo.losol.no/).

> **Lexical version**: we are keeping the lexical version in sync with the [lexical version used in Payload CMS](https://github.com/payloadcms/payload/blob/main/packages/richtext-lexical/package.json), to prevent multiple versions making trouble.

## Installation

```bash
pnpm add @eventuras/scribo-markdown
```

> **Renamed in 0.11.0**: this package was called `@eventuras/scribo`. That name is deprecated and now only re-exports `@eventuras/scribo-markdown`, so existing imports keep working. To move, replace `@eventuras/scribo` with `@eventuras/scribo-markdown` in your dependencies and imports, `style.css` and the plugin subpaths included.

## Usage

**Important**: You must import the CSS file for Scribo to display correctly:

### MarkdownEditor (WYSIWYG Editor)

```tsx
import "@eventuras/scribo-markdown/style.css";
import { MarkdownEditor } from "@eventuras/scribo-markdown";

function MyComponent() {
  return <MarkdownEditor initialMarkdown="# Hello World" />;
}
```

### MarkdownInput (Form-ready Input)

For use with native HTML forms (FormData API):

```tsx
import "@eventuras/scribo-markdown/style.css";
import { MarkdownInput } from "@eventuras/scribo-markdown";

function MyForm() {
  return (
    <form>
      <MarkdownInput
        name="description"
        label="Description"
        placeholder="Enter markdown..."
        defaultValue="# Hello"
        maxLength={500}
        className="mb-4"
        labelClassName="font-bold"
        editorClassName="border rounded"
        errorClassName="text-red-500"
      />
      <button type="submit">Submit</button>
    </form>
  );
}
```

The `MarkdownInput` component is framework-agnostic and provides:

- Hidden input for FormData submission
- Optional label and validation
- Flexible styling via className props
- Character limit validation

### Dependencies

React is the only peer dependency:

```bash
pnpm add react react-dom
```

The Lexical packages and the two Scribo packages below are regular dependencies of Scribo and are installed with it.

### Code blocks and syntax highlighting

Code blocks are plain: Scribo does **not** syntax highlight code, and never has. The toolbar's language picker only sets the language of the code fence, which is kept in the Markdown for whatever renders it later.

There is nothing to import or install for this. Earlier versions of this README told apps to import Prism grammars; that had no effect, and with pnpm's isolated installs an app cannot resolve `prismjs` through Scribo in any case.

The language list comes from `@eventuras/scribo-code-prism`. Highlighting is an option of that package for editors built on the core (see below); `MarkdownEditor` does not switch it on.

### Links

A link may point to an `http:`, `https:`, `mailto:`, `tel:` or `sms:` URL. The link editor, and a URL pasted over a selection, only make a link from a complete URL of one of those kinds, written out in full (`https://example.com`, not `https:/example.com`); an address typed as `www.example.com` gets `https://` in front. Anything else is turned down, and the link editor stays open with the field marked invalid. A link that is already in the Markdown is kept as it is, but the editor never opens an unsupported URL: the link editor shows it with `about:blank`, and Ctrl+click (Command+click) on it in the text opens nothing. A supported URL opens in a new tab with `noopener`.

The link button and Ctrl+K (Command+K on Apple platforms) start a link with the placeholder `https://`, for the link editor to fill in.

### Keyboard and accessibility

- The toolbar's menus (block type, code language) are menu buttons: Enter, Space, Arrow Down or Arrow Up opens one, the arrow keys move between the items and wrap around, Home and End go to the first and last item, and Escape or Tab closes the menu and returns focus to its button.
- Every control without text is a `<button>` with an accessible name, the link editor's edit, remove, save and cancel included.
- A schedule item's handle reorders by dragging, or with Arrow Up and Arrow Down when it has focus.
- Tooltips show the shortcuts of the platform: Command on Apple platforms, Ctrl elsewhere. The shortcuts themselves work with either key.

## Packages

Scribo is a small monorepo. `@eventuras/scribo-markdown` is the Markdown editor above, and a preset over a core that can also be used on its own:

- **`@eventuras/scribo-markdown`**: `MarkdownEditor` and `MarkdownInput`, with the callout and schedule plugins at `./plugins/callout` and `./plugins/schedule`. The only package that knows eventuras' defaults.
- **`@eventuras/scribo-core`**: the clean core. Extensions for rich text, a toolbar built from data, Markdown and code blocks, on Lexical's extension API. No highlighter and no app-specific nodes.
- **`@eventuras/scribo-react`**: React bindings for the core: a toolbar built from its items, a language picker for code blocks and a placeholder.
- **`@eventuras/scribo-code-prism`**: Prism as a syntax highlighter for the core's code blocks. It gives the language list, and highlighting as an option.
- **`@eventuras/scribo-music-core`**: music in plain TypeScript, with no dependencies: a score engine with a short text format and a layout, and a song model with chords, transposing and ChordPro. No Lexical, no React, no DOM.
- **`@eventuras/scribo-chords`**: songs with chords, as an extension for the core, on the song model of `@eventuras/scribo-music-core`: chord and song nodes, ChordPro in Markdown, a reader and a play mode.
- **`@eventuras/scribo-notation`**: written music, as an extension for the core, on the score engine of `@eventuras/scribo-music-core`: a notation block drawn as a score and kept in Markdown as a fenced `notation` block, and `ScoreView` at `./react`, which draws a part with no editor.
- **`@eventuras/scribo-book-core`**: books made of pages, photo books first, in plain TypeScript: a book model, operations on it, templates and a grid to make them on, the book as a document, a layout in millimetres, validation, suggested layouts and a plan that spreads a pile of photos over a whole book. No Lexical, no React, no DOM. Early: the first part of a larger design.
- **`@eventuras/scribo-book-react`**: a reader for those books in React, at `./reader`: `BookFlow`, the book as one column of plain elements, and `BookView`, the book as pages and spreads laid out as printed. No Lexical and no stylesheet. Early: the editing surface comes later.
- **`@eventuras/scribo-book-pdf`**: a print file for those books: the inside pages as one PDF and the cover as another, with bleed, embedded fonts and the photos as the files they are. sRGB, or text in CMYK with an output intent, and PDF/X-4 on request. Early: not yet through a printer's preflight.
- **`@eventuras/scribo`**: deprecated, the old name of `@eventuras/scribo-markdown`. It re-exports it and nothing else.

Every package pins `lexical` and `@lexical/*` to the same exact version.

### Plugins

`MarkdownEditor` and `MarkdownInput` take plugins:

```tsx
import { MarkdownEditor } from "@eventuras/scribo-markdown";
import { calloutPlugin } from "@eventuras/scribo-markdown/plugins/callout";
import { schedulePlugin } from "@eventuras/scribo-markdown/plugins/schedule";

<MarkdownEditor plugins={[schedulePlugin, calloutPlugin]} />;
```

A plugin is a `ScriboPlugin` object (`nodes`, `transformers`, `toolbarButtons`, `editorPlugins`), or wraps a Lexical extension in its `extension` field, which is how the two plugins above are made. The editor is set up once, from the plugins of the first render; later changes to the `plugins` prop do not reach it.

### Building your own editor on the core

```tsx
import { BaseExtension, ToolbarExtension, defineExtension } from "@eventuras/scribo-core";
import { codeBlocks } from "@eventuras/scribo-core/extensions/code";
import { HeadingExtension } from "@eventuras/scribo-core/extensions/heading";
import { MarkdownExtension } from "@eventuras/scribo-core/markdown";
import { Toolbar } from "@eventuras/scribo-react";
import { prismHighlighter } from "@eventuras/scribo-code-prism";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";

const editor = defineExtension({
  name: "my-editor",
  dependencies: [
    BaseExtension,
    HeadingExtension,
    ...codeBlocks({ highlighter: prismHighlighter, highlight: true }),
    ToolbarExtension,
    MarkdownExtension,
  ],
});

<LexicalExtensionComposer extension={editor}>
  <Toolbar />
</LexicalExtensionComposer>;
```

See [packages/scribo-core](https://github.com/losol/scribo/blob/main/packages/scribo-core/README.md), [packages/scribo-react](https://github.com/losol/scribo/blob/main/packages/scribo-react/README.md), [packages/scribo-code-prism](https://github.com/losol/scribo/blob/main/packages/scribo-code-prism/README.md), [packages/scribo-music-core](https://github.com/losol/scribo/blob/main/packages/scribo-music-core/README.md), [packages/scribo-chords](https://github.com/losol/scribo/blob/main/packages/scribo-chords/README.md), [packages/scribo-notation](https://github.com/losol/scribo/blob/main/packages/scribo-notation/README.md), [packages/scribo-book-core](https://github.com/losol/scribo/blob/main/packages/scribo-book-core/README.md) and [packages/scribo-book-react](https://github.com/losol/scribo/blob/main/packages/scribo-book-react/README.md), [packages/scribo-book-pdf](https://github.com/losol/scribo/blob/main/packages/scribo-book-pdf/README.md).

The repository also holds **Los Office** (`apps/office`), a standalone single-page app built on these packages: notes and songs today, books later. Its build is published as `@eventuras/los-office`, for a host to serve; see [its README](https://github.com/losol/scribo/blob/main/apps/office/README.md).

## Develop

```bash
pnpm install
pnpm dev     # the demo, with the workspace packages loaded from source
pnpm lint
pnpm test
pnpm build   # builds the packages in dependency order
pnpm check:dist-types   # after a build: the declarations resolve under NodeNext
```

Relative imports in the packages carry `.js`, also for a `.ts` or `.tsx` module (`./score/index.js`, not `./score`). The declarations keep them as written, and a TypeScript project on `moduleResolution: "NodeNext"` needs them; `pnpm lint` enforces it.

## Release

Quick release process:

```bash
# 1. Create changeset (choose one)
pnpm changeset                 # Manual (recommended)
pnpm changeset:suggest         # Auto-generate from commits

# 2. Version package
pnpm changeset:version

# 3. Commit and push (create PR to main)
git checkout -b release/scribo-v0.x.x
git add .
git commit -m "chore(scribo): release v0.x.x"
git push origin release/scribo-v0.x.x

# 4. Merge PR to main, then automated workflow will publish to npm and create GitHub release
```

For detailed release instructions, including setup and troubleshooting, see [RELEASE.md](https://github.com/losol/scribo/blob/main/RELEASE.md).

## Credits

Scribo is built on the [Lexical framework](https://lexical.dev/), and most of the code in the repo is done by [Meta under MIT license](https://github.com/facebook/lexical).

## Learn More

- [Lexical](https://lexical.dev/)
