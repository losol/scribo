---
"@eventuras/scribo-core": minor
---

An empty document round-trips: `importJSON` accepts the empty root that `exportJSON` gives for an editor that never had content, and empties the editor. It used to throw, because Lexical's `setEditorState` refuses an empty state. The new `emptyDocument()` is the JSON of a new document, one empty paragraph.
