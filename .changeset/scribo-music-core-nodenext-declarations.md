---
"@eventuras/scribo-music-core": patch
---

Declarations now import their own files with `.js`, so TypeScript projects on `moduleResolution: "NodeNext"` (or `"Node16"`) see every type. Before, a name re-exported through one of the package's own files was missing for them, or typed as `any`. The JavaScript is unchanged.
