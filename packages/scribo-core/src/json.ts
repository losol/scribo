import {
  $getRoot,
  $setSelection,
  type LexicalEditor,
  type SerializedEditorState,
  type SerializedParagraphNode,
} from 'lexical';

/** The editor's document as Lexical JSON, the exact form of the node tree. */
export function exportJSON(editor: LexicalEditor): SerializedEditorState {
  return editor.getEditorState().toJSON();
}

/**
 * Replaces the editor's document with Lexical JSON, as an object or a string.
 * Every node type in it must be registered by one of the editor's extensions.
 *
 * A document with nothing in the root, which is what {@link exportJSON} gives
 * for an editor that never had content, empties the editor.
 */
export function importJSON(editor: LexicalEditor, json: SerializedEditorState | string): void {
  const state = editor.parseEditorState(json);
  if (!state.isEmpty()) {
    editor.setEditorState(state);
    return;
  }
  // Lexical's setEditorState refuses a state with an empty root, so empty the
  // document in an update instead, and give the root the properties of the
  // imported one (its format, direction and indent).
  const { root } = state.toJSON();
  editor.update(
    () => {
      $getRoot().clear().updateFromJSON(root);
      $setSelection(null);
    },
    { discrete: true }
  );
}

/**
 * A new document: one empty paragraph, in the exact form {@link exportJSON}
 * gives for it. Use it as the content of a new note; an editor always has
 * paragraphs, whatever other extensions it is built from.
 */
export function emptyDocument(): SerializedEditorState {
  const paragraph: SerializedParagraphNode = {
    children: [],
    direction: null,
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  };
  return {
    root: {
      children: [paragraph],
      direction: null,
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };
}
