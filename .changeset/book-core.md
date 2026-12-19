---
"@eventuras/scribo-book-core": minor
---

**New package: books made of pages, photo books first, in plain TypeScript.** The first part of the design in `packages/scribo-book-core/docs/spec.md`: a book model stored as JSON; operations as plain objects (`applyOp`, `applyOps`) that an editor and an agent share; templates as data, for a page, a spread, the cover and the spine; the book as a document (`flowBook`, `outlineBook`) with chapters, headings and figures; a layout in millimetres (`layoutBook`) with bleed, a photo cut at the fold of a spread, and the cover as one sheet of back, spine and front; and validation as codes (`validateBook`). No React, no Lexical, no DOM, and no dependencies yet. Text is placed but not set in lines, and there is no reader, PDF or editor: those are the next parts. The model may still change.
