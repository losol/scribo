---
"@eventuras/scribo-core": minor
"@eventuras/scribo-react": minor
"@eventuras/scribo-code-prism": minor
"@eventuras/scribo-chords": minor
"@eventuras/scribo-notation": minor
---

**Lexical is the app's.** The building blocks no longer bring Lexical pinned to the version Payload CMS uses. They ask for `lexical` and the `@lexical/*` packages they use as peer dependencies, in one range: `>=0.50.0 <0.55.0`. An app gets one copy of Lexical, at the version it chooses, and can use a Scribo extension in another Lexical editor of the same version.

- Every `@lexical/*` package depends on `lexical` at exactly its own version, so keep them all at one version. pnpm and npm install missing peers on their own, at the newest version in the range; add them yourself to choose another.
- A package that depends on the core also asks for the Lexical packages the core asks for, so its manifest names all of them.
- `@eventuras/scribo-core` no longer names `@lexical/text`, which it never imported.
- The packages are tested on both ends of the range, 0.50.0 and 0.54.0. Markdown export is Lexical's, so it follows the version the app has: from 0.53, text that would read back as syntax is escaped (a checklist marker that is text as `[ &#93;`).
