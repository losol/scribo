---
"@eventuras/scribo-markdown": patch
---

Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, `MarkdownEditor`, `MarkdownInput` and the exports of the two plugin entries came through as `any` for them.

The TypeScript source this package ships imports its own files with `.js` too, for a `.ts` or `.tsx` module. A bundler that builds TypeScript, such as Vite or esbuild, resolves `./MarkdownEditor.js` to `MarkdownEditor.tsx`; with webpack, that takes `resolve.extensionAlias`.
