---
"@eventuras/scribo-core": minor
---

`importJSON` accepts the empty root that `exportJSON` gives for an editor that never had content, and imports it as one empty paragraph in that root. It used to throw, because Lexical's `setEditorState` refuses an empty state. The new `emptyDocument()` is the JSON of a new document, one empty paragraph.

Checklists, in the new entry `@eventuras/scribo-core/extensions/checklist`: `ChecklistExtension` on Lexical's own check list, with a `check` toolbar item, `TOGGLE_CHECKLIST_ITEM_COMMAND` to tick an item (also in a read-only editor) and, with the Markdown extension, `- [ ]` / `- [x]` in, out and while typing. `TOGGLE_LIST_COMMAND` now also takes `"check"`. For a reader without an editor, `getChecklistItems` and `toggleChecklistItem` work on the JSON alone.
