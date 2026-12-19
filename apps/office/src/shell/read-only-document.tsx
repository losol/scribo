import { Button } from '@eventuras/ratio-ui/core/Button';
import { Play } from '@eventuras/ratio-ui/icons';
import { PlayMode, SongReader, ViewControls } from '@eventuras/scribo-chords/react';
import { DEFAULT_VIEW, shownKey, type ViewSettings } from '@eventuras/scribo-music-core/song';
import type { SerializedEditorState } from 'lexical';
import { type JSX, useCallback, useMemo, useState } from 'react';

import { songOfDocument } from '../document/bodies';
import type { DocumentKind } from '../document/envelope';
import { NoteReader } from '../editor/note-reader';
import { useMessages } from '../messages';

/**
 * A document shown to be read, not changed: one shared with the reader, or
 * one opened by a public link. Its title as a heading; a song through the
 * chords package's reader and play mode, with transpose, capo and H/B as
 * state of this page (never stored); a note in an editor that is not
 * editable, with no toolbar. Nothing here saves, keeps a draft or reaches the
 * store.
 */
export function ReadOnlyDocument({
  document,
}: {
  document: { kind: DocumentKind; title: string; body: SerializedEditorState };
}): JSX.Element {
  return (
    <div className="office-read" data-kind={document.kind}>
      <h1 className="office-read-title" data-testid="read-title">
        {document.title}
      </h1>
      {document.kind === 'song' ? (
        <ReadOnlySong title={document.title} body={document.body} />
      ) : (
        <NoteReader body={document.body} />
      )}
    </div>
  );
}

function ReadOnlySong({
  title,
  body,
}: {
  title: string;
  body: SerializedEditorState;
}): JSX.Element {
  const m = useMessages();
  const [view, setView] = useState<ViewSettings>(DEFAULT_VIEW);
  const [playing, setPlaying] = useState(false);
  const stop = useCallback(() => setPlaying(false), []);
  const song = useMemo(() => songOfDocument({ title, body }), [title, body]);
  if (!song) return <p className="office-hint">{m.songEmpty}</p>;
  const key = song.meta.key ?? '';
  return (
    <>
      <div className="office-view" title={m.viewNotStored}>
        <ViewControls view={view} onChange={setView} />
        {key && (
          <span className="office-shown-key" data-testid="shown-key">
            {m.chords.key(shownKey(key, view))}
          </span>
        )}
        <span className="grow" />
        <Button
          variant="primary"
          size="sm"
          icon={<Play size={16} aria-hidden="true" />}
          onClick={() => setPlaying(true)}
          testId="play"
        >
          {m.playMode}
        </Button>
      </div>
      <div className="office-sheet office-read-sheet" data-testid="reader">
        <SongReader song={song} title={title} view={view} header={false} />
      </div>
      {playing && (
        <PlayMode song={song} title={title} view={view} onViewChange={setView} onClose={stop} />
      )}
    </>
  );
}
