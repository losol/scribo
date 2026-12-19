import { defineExtension } from '@eventuras/scribo-core';
import { LinkEditor, Placeholder } from '@eventuras/scribo-react';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import type { SerializedEditorState } from 'lexical';
import { type JSX, useMemo } from 'react';

import { useMessages } from '../messages';
import { ChangePlugin } from './change-plugin';
import { EditorToolbar } from './editor-toolbar';
import { NoteExtension } from './note-extension';

/**
 * The note editor: the note extension with the stored body as its first
 * state. The body is read once, when the editor mounts; give the component a
 * new `key` to load another.
 */
export function NoteEditor({
  body,
  onChange,
}: {
  body: SerializedEditorState;
  onChange: (body: SerializedEditorState) => void;
}): JSX.Element {
  const m = useMessages();
  const extension = useMemo(
    () =>
      defineExtension({
        name: 'loskontoret/note-editor',
        dependencies: [NoteExtension],
        $initialEditorState: JSON.stringify(body),
      }),
    // Read once: see above.
    // oxlint-disable-next-line react/exhaustive-deps
    []
  );
  return (
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      <ChangePlugin onChange={onChange} />
      <EditorToolbar />
      {/* The address of the link the caret is in, and the field the toolbar's link item asks in.
          It takes http, https, mailto and tel addresses and refuses the rest. */}
      <LinkEditor className="office-link" labels={m.link} />
      <div className="office-sheet">
        <ContentEditable className="office-note" aria-label={m.noteBody} />
        <Placeholder>
          <div className="office-placeholder" aria-hidden="true">
            {m.notePlaceholder}
          </div>
        </Placeholder>
      </div>
    </LexicalExtensionComposer>
  );
}
