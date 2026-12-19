import { Button } from '@eventuras/ratio-ui/core/Button';
import { Play } from '@eventuras/ratio-ui/icons';
import { setSongMeta } from '@eventuras/scribo-chords';
import { PlayMode, SongReader, ViewControls } from '@eventuras/scribo-chords/react';
import { DEFAULT_VIEW, shownKey, type ViewSettings } from '@eventuras/scribo-music-core/song';
import type { LexicalEditor, SerializedEditorState } from 'lexical';
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { shownSongKey, songOfDocument, storedSongKey } from '../document/bodies';
import { SongEditor } from '../editor/song-editor';
import { useMessages } from '../messages';

/**
 * A song has three faces, and the chords package keeps them apart:
 *
 * - the **editor** (`SongEditor`): Lexical, with chords drawn by React;
 * - the **reader** (`SongReader`): drawn from the `Song` model, no editor;
 * - **play mode** (`PlayMode`): the same model, full screen, scrolling.
 *
 * The two views get their song from the JSON the page would store
 * (`songOfDocument`), so what is read is what is saved. The view settings
 * (transpose, capo, notation) are state of this page and are handed to all
 * three; they are never written to the document.
 */
export function SongPage({
  title,
  storedBody,
  body,
  onChange,
}: {
  title: string;
  /** The body the editor starts from. */
  storedBody: SerializedEditorState;
  /** The body as it is now, for the reader and play mode. */
  body: SerializedEditorState;
  onChange: (body: SerializedEditorState) => void;
}): JSX.Element {
  const m = useMessages();
  const [view, setView] = useState<ViewSettings>(DEFAULT_VIEW);
  const [mode, setMode] = useState<'edit' | 'read'>('edit');
  const [playing, setPlaying] = useState(false);
  const editorRef = useRef<LexicalEditor | null>(null);
  const onEditor = useCallback((editor: LexicalEditor | null) => {
    editorRef.current = editor;
  }, []);
  const stop = useCallback(() => setPlaying(false), []);

  const song = useMemo(() => songOfDocument({ title, body }), [title, body]);
  const key = song?.meta.key ?? '';
  // What is in the key field while it is being typed in; null shows the stored key.
  const [typedKey, setTypedKey] = useState<string | null>(null);
  const typedIsKey = typedKey === null || storedSongKey(typedKey, view.notation) !== null;

  /**
   * The key is a fact of the song, stored on its node in English names, as
   * the chords are. The field shows and reads it in the notation the song is
   * shown in (`storedSongKey`); text that is no key is not stored.
   */
  const onKey = (typed: string) => {
    setTypedKey(typed);
    const stored = storedSongKey(typed, view.notation);
    if (stored === null || !editorRef.current) return;
    setSongMeta(editorRef.current, { key: stored || null });
  };

  /**
   * A song has its title in two places: the document's, which this page
   * edits, and the song node's. The document's is the one shown (it is
   * handed to the reader and play mode, and wins in an export), and a change
   * of it here is written to the node too, so the two stay the same. Not
   * when the page opens: opening a document must not save it.
   */
  const lastTitle = useRef(title);
  useEffect(() => {
    if (lastTitle.current === title) return;
    lastTitle.current = title;
    if (editorRef.current) setSongMeta(editorRef.current, { title });
  }, [title]);

  return (
    <>
      <div className="office-song-head">
        <div className="office-tabs" role="tablist" aria-label={m.songMode}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            onClick={() => setMode('edit')}
          >
            {m.edit}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'read'}
            onClick={() => setMode('read')}
          >
            {m.read}
          </button>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<Play size={16} aria-hidden="true" />}
          disabled={!song}
          onClick={() => setPlaying(true)}
          testId="play"
        >
          {m.playMode}
        </Button>
      </div>

      <div className="office-view" title={m.viewNotStored}>
        <label className="office-key">
          <span>{m.songKey}</span>
          <input
            aria-label={m.songKey}
            value={typedKey ?? (key ? shownSongKey(key, view.notation) : '')}
            placeholder="G"
            size={4}
            aria-invalid={!typedIsKey}
            onChange={(event) => onKey(event.target.value)}
            onBlur={() => setTypedKey(null)}
            data-testid="song-key"
          />
        </label>
        <ViewControls view={view} onChange={setView} />
        {key && (
          <span className="office-shown-key" data-testid="shown-key">
            {m.chords.key(shownKey(key, view))}
          </span>
        )}
      </div>

      {/* The editor stays mounted while reading: it holds the song. */}
      <div hidden={mode !== 'edit'}>
        <SongEditor body={storedBody} view={view} onChange={onChange} onEditor={onEditor} />
        <p className="office-hint">{m.songHint}</p>
      </div>
      {mode === 'read' && song && (
        <div className="office-sheet" data-testid="reader">
          <SongReader song={song} title={title} view={view} header={false} />
        </div>
      )}
      {playing && song && (
        <PlayMode song={song} title={title} view={view} onViewChange={setView} onClose={stop} />
      )}
    </>
  );
}
