import {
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
 * for an editor that never had content, is imported as one empty paragraph in
 * that root: the document {@link emptyDocument} gives, with the root's own
 * format, direction and indent.
 */
export function importJSON(editor: LexicalEditor, json: SerializedEditorState | string): void {
  const document: SerializedEditorState = typeof json === 'string' ? JSON.parse(json) : json;
  // Lexical cannot hold an empty root once it has had content: setEditorState
  // refuses it, and so does the undo that would go back to it. So the
  // emptiness is read from the input and filled in before parsing. A state
  // that only comes out empty because parsing failed still reaches
  // setEditorState, and is refused there.
  const filled =
    document.root.children.length === 0
      ? { ...document, root: { ...document.root, children: [emptyParagraph()] } }
      : document;
  editor.setEditorState(editor.parseEditorState(filled));
}

function emptyParagraph(): SerializedParagraphNode {
  return {
    children: [],
    direction: null,
    format: '',
    indent: 0,
    type: 'paragraph',
    version: 1,
    textFormat: 0,
    textStyle: '',
  };
}

/**
 * A new document: one empty paragraph, in the exact form {@link exportJSON}
 * gives for it. Use it as the content of a new note; an editor always has
 * paragraphs, whatever other extensions it is built from.
 */
export function emptyDocument(): SerializedEditorState {
  return {
    root: {
      children: [emptyParagraph()],
      direction: null,
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };
}
