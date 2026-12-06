import type { ReadonlySignal } from '@lexical/extension';
import { $getSelection, $isNodeSelection, type LexicalEditor, type NodeKey } from 'lexical';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

/** The value of a signal, kept current. */
export function useSignalValue<Value>(signal: ReadonlySignal<Value>): Value {
  const [subscribe, getSnapshot] = useMemo(
    () => [(listener: () => void) => signal.subscribe(listener), () => signal.peek()] as const,
    [signal]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Whether the editor can be edited, kept current. */
export function useEditable(editor: LexicalEditor): boolean {
  const subscribe = useCallback(
    (listener: () => void) => editor.registerEditableListener(listener),
    [editor]
  );
  const getSnapshot = () => editor.isEditable();
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Whether a node is selected as a node selection, as a block is with the arrow keys, kept current. */
export function useNodeSelected(editor: LexicalEditor, key: NodeKey): boolean {
  const subscribe = useCallback(
    (listener: () => void) => editor.registerUpdateListener(listener),
    [editor]
  );
  const getSnapshot = () =>
    editor.getEditorState().read(() => {
      const selection = $getSelection();
      return $isNodeSelection(selection) && selection.has(key);
    });
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
