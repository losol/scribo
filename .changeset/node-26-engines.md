---
"@eventuras/scribo": patch
"@eventuras/scribo-chords": patch
"@eventuras/scribo-code-prism": patch
"@eventuras/scribo-core": patch
"@eventuras/scribo-markdown": patch
"@eventuras/scribo-music-core": patch
"@eventuras/scribo-notation": patch
"@eventuras/scribo-react": patch
---

**Node 26 and later are supported.** `engines.node` is now `>=24.0.0`, without the upper bound `<25.0.0`, so a project on Node 26 (the current LTS) no longer gets an engine warning from pnpm or npm. Nothing else changes; CI now also tests and builds on Node 26.
