import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import type { SerializedEditorState } from 'lexical';
import { type JSX, useEffect, useMemo } from 'react';

import { useMessages } from '../messages';
import { noteReaderExtension } from './note-extension';

/**
 * Links in a note one reads, not one's own, open in a new tab with no
 * referrer and no way back to this page (`rel="noopener noreferrer"`): the
 * page may be a public link's, whose address must go nowhere.
 */
function SafeLinks(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const mark = () => {
      for (const link of editor.getRootElement()?.querySelectorAll('a') ?? []) {
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
      }
    };
    mark();
    return editor.registerUpdateListener(mark);
  }, [editor]);
  return null;
}

/**
 * A note shown to be read: the note extension, not editable, with no
 * toolbar, no link editor and no change listener. The body is read once,
 * when it mounts; give the component a new `key` to show another.
 */
export function NoteReader({ body }: { body: SerializedEditorState }): JSX.Element {
  const m = useMessages();
  // Read once: see above.
  // oxlint-disable-next-line react/exhaustive-deps
  const extension = useMemo(() => noteReaderExtension(body), []);
  return (
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      <SafeLinks />
      <div className="office-sheet office-read-sheet" data-testid="note-reader">
        <ContentEditable className="office-note" aria-label={m.noteBody} aria-readonly="true" />
      </div>
    </LexicalExtensionComposer>
  );
}
