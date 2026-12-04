# @eventuras/scribo (deprecated)

This package has been renamed to [`@eventuras/scribo-markdown`](https://www.npmjs.com/package/@eventuras/scribo-markdown). From 0.11.0 it only re-exports that package, so existing imports keep working. It has no code of its own, and new work only goes into `@eventuras/scribo-markdown`.

To move, swap the dependency and replace the package name in your imports:

```bash
pnpm remove @eventuras/scribo
pnpm add @eventuras/scribo-markdown
```

```diff
-import "@eventuras/scribo/style.css";
-import { MarkdownEditor } from "@eventuras/scribo";
-import { calloutPlugin } from "@eventuras/scribo/plugins/callout";
+import "@eventuras/scribo-markdown/style.css";
+import { MarkdownEditor } from "@eventuras/scribo-markdown";
+import { calloutPlugin } from "@eventuras/scribo-markdown/plugins/callout";
```

Nothing else changes: the exports, the props and the stylesheet are the same.

The editor's documentation is in the [Scribo repository](https://github.com/losol/scribo).
