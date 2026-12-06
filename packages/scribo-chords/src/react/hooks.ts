import type { Song, ViewSettings } from '@eventuras/scribo-music-core/song';
import type { ReadonlySignal } from '@lexical/extension';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { type LexicalEditor, mergeRegister } from 'lexical';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { getChordsViewSignal, setChordsView } from '../extension.js';
import { $getSelectedSongNode, $getSongNodes, getSong } from '../songs.js';

/** The value of a signal, kept current. */
export function useSignalValue<Value>(signal: ReadonlySignal<Value>): Value {
  const [subscribe, getSnapshot] = useMemo(
    () => [(listener: () => void) => signal.subscribe(listener), () => signal.peek()] as const,
    [signal]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * A value read from the editor, kept current as the document, the selection
 * or whether it is editable changes. `read` must return a primitive, or the
 * same object while nothing changed.
 */
export function useEditorValue<Value>(
  editor: LexicalEditor,
  read: (editor: LexicalEditor) => Value
): Value {
  const subscribe = useCallback(
    (listener: () => void) =>
      mergeRegister(
        editor.registerUpdateListener(listener),
        editor.registerEditableListener(listener)
      ),
    [editor]
  );
  // Read while rendering, so a new `read` gives its value in the same render.
  const getSnapshot = () => read(editor);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * How the editor shows chords, and a function to change it. Changing the view
 * never changes the document. Use it inside the editor's composer.
 */
export function useChordsView(): [
  view: ViewSettings,
  setView: (view: ViewSettings | ((current: ViewSettings) => ViewSettings)) => void,
] {
  const [editor] = useLexicalComposerContext();
  const view = useSignalValue(getChordsViewSignal(editor));
  const setView = useCallback(
    (next: ViewSettings | ((current: ViewSettings) => ViewSettings)) => {
      setChordsView(editor, next);
    },
    [editor]
  );
  return [view, setView];
}

function readSongKey(editor: LexicalEditor): string | null {
  return editor
    .getEditorState()
    .read(() => ($getSelectedSongNode() ?? $getSongNodes()[0])?.getMeta().key ?? null, {
      editor,
    });
}

/**
 * The stored key of the song the selection is in, or of the document's first
 * song without one. Null when that song has no key. Use it inside the
 * editor's composer.
 */
export function useSongKey(): string | null {
  const [editor] = useLexicalComposerContext();
  return useEditorValue(editor, readSongKey);
}

/**
 * The first song of the editor's document, kept current as it is edited, for
 * a reader beside the editor or for saving. Null when the document has no
 * song. Use it inside the editor's composer.
 */
export function useSong(): Song | null {
  const [editor] = useLexicalComposerContext();
  const [song, setSong] = useState(() => getSong(editor));
  useEffect(() => {
    setSong(getSong(editor));
    return editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
      // A change of selection alone leaves the song as it is.
      if (dirtyElements.size > 0 || dirtyLeaves.size > 0) setSong(getSong(editor));
    });
  }, [editor]);
  return song;
}
