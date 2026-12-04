import type { LexicalEditor, SerializedEditorState } from 'lexical';

/** The editor's document as Lexical JSON, the exact form of the node tree. */
export function exportJSON(editor: LexicalEditor): SerializedEditorState {
  return editor.getEditorState().toJSON();
}

/**
 * Replaces the editor's document with Lexical JSON, as an object or a string.
 * Every node type in it must be registered by one of the editor's extensions.
 */
export function importJSON(editor: LexicalEditor, json: SerializedEditorState | string): void {
  editor.setEditorState(editor.parseEditorState(json));
}
