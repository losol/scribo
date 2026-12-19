import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import type { LexicalEditor, SerializedEditorState } from 'lexical';
import { useEffect } from 'react';

/**
 * Tells the page when the document changed, with the JSON to store, and hands
 * it the editor. A change of selection alone is not a change, and neither is
 * an update that leaves the JSON as it was.
 */
export function ChangePlugin({
  onChange,
  onEditor,
}: {
  onChange: (body: SerializedEditorState) => void;
  onEditor?: (editor: LexicalEditor | null) => void;
}): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
  }, [editor, onEditor]);

  useEffect(() => {
    let stored = JSON.stringify(editor.getEditorState().toJSON());
    return editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
      const body = editorState.toJSON();
      const text = JSON.stringify(body);
      if (text === stored) return;
      stored = text;
      onChange(body);
    });
  }, [editor, onChange]);

  return null;
}
