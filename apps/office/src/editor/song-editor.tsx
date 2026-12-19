import { setChordsView } from '@eventuras/scribo-chords';
import { ChordPalette, ChordsReactExtension, SectionButtons } from '@eventuras/scribo-chords/react';
import { defineExtension } from '@eventuras/scribo-core';
import type { ViewSettings } from '@eventuras/scribo-music-core/song';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import type { LexicalEditor, SerializedEditorState } from 'lexical';
import { type JSX, useEffect, useMemo } from 'react';

import { useMessages } from '../messages';
import { ChangePlugin } from './change-plugin';
import { EditorToolbar } from './editor-toolbar';
import { songExtension } from './song-extension';

/** The page's view is the editor's view. Nothing is written to the document. */
function ViewPlugin({ view }: { view: ViewSettings }): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => setChordsView(editor, view), [editor, view]);
  return null;
}

/**
 * The song editor. This is the one place the song meets Lexical and the DOM:
 * the headless song extension, plus `ChordsReactExtension` to draw each chord
 * as a chip. The reader and play mode are not here; they are drawn from the
 * stored JSON with no editor at all (see song-page.tsx).
 *
 * The body is read once, when the editor mounts; give the component a new
 * `key` to load another.
 */
export function SongEditor({
  body,
  view,
  onChange,
  onEditor,
}: {
  body: SerializedEditorState;
  view: ViewSettings;
  onChange: (body: SerializedEditorState) => void;
  onEditor: (editor: LexicalEditor | null) => void;
}): JSX.Element {
  const m = useMessages();
  const { verse, chorus, bridge, tab } = m.chords.sections;
  const extension = useMemo(
    () =>
      defineExtension({
        name: 'loskontoret/song-editor',
        dependencies: [songExtension({ verse, chorus, bridge, tab }), ChordsReactExtension],
        $initialEditorState: JSON.stringify(body),
      }),
    // Read once: see above. These are the section words the editor starts
    // with; `SectionButtons` below writes the catalog's words to the editor
    // whenever they change, so a new section is named in the page's language
    // also after the language was switched.
    // oxlint-disable-next-line react/exhaustive-deps
    []
  );
  return (
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      <ChangePlugin onChange={onChange} onEditor={onEditor} />
      <ViewPlugin view={view} />
      <div className="office-song-tools">
        <EditorToolbar />
        <SectionButtons />
        <ChordPalette />
      </div>
      <div className="office-sheet">
        <ContentEditable className="office-song" aria-label={m.songBody} />
      </div>
    </LexicalExtensionComposer>
  );
}
