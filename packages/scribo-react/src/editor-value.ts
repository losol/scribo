import { effect, getPeerDependencyFromEditor } from '@lexical/extension';
import type { HistoryExtension } from '@lexical/history';
import { type LexicalEditor, mergeRegister } from 'lexical';
import { useEffect, useState } from 'react';

const HISTORY_EXTENSION_NAME: (typeof HistoryExtension)['name'] = '@lexical/history/History';

/**
 * Calls `onChange` whenever something a toolbar shows may have changed: the
 * document or selection, whether the editor is editable, and whether there is
 * something to undo or redo.
 */
function subscribe(editor: LexicalEditor, onChange: () => void): () => void {
  const history = getPeerDependencyFromEditor<typeof HistoryExtension>(
    editor,
    HISTORY_EXTENSION_NAME
  );
  return mergeRegister(
    editor.registerUpdateListener(onChange),
    editor.registerEditableListener(onChange),
    history
      ? effect(() => {
          // Reading the signals subscribes the effect to them.
          void history.output.canUndo.value;
          void history.output.canRedo.value;
          onChange();
        })
      : () => {}
  );
}

/**
 * Reads a value from the editor and keeps it current. `read` must return a
 * primitive, or the same object while nothing changed, like a selector.
 */
export function useEditorValue<T>(editor: LexicalEditor, read: (editor: LexicalEditor) => T): T {
  const [value, setValue] = useState(() => read(editor));
  useEffect(() => {
    const refresh = () => setValue(read(editor));
    refresh();
    return subscribe(editor, refresh);
  }, [editor, read]);
  return value;
}
