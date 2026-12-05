import {
  $getSongNodes,
  getSong,
  SongDocumentExtension,
  setChordsView,
  setSong,
} from '@eventuras/scribo-chords';
import {
  ChordPalette,
  ChordsReactExtension,
  PlayMode,
  SectionButtons,
  SongReader,
  ViewControls,
} from '@eventuras/scribo-chords/react';
import {
  chordSymbols,
  DEFAULT_VIEW,
  detectNotation,
  formatChordPro,
  hasBareB,
  importNotation,
  type Notation,
  parseChordPro,
  parseChordsOverLyrics,
  SAMPLE_CHORDPRO,
  type Song,
  type SongMeta,
  shownKey,
  toStoredKey,
  type ViewSettings,
} from '@eventuras/scribo-chords/song';
import { BaseExtension, ToolbarExtension } from '@eventuras/scribo-core';
import { Toolbar } from '@eventuras/scribo-react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { defineExtension, type LexicalEditor } from 'lexical';
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * A song editor is the core's editor with the chords extension on it: the
 * base, a document that is one song, chords drawn by React, and the core's
 * toolbar. The sample song is the document it starts with.
 */
const songEditor = defineExtension({
  name: '@eventuras/scribo-chords/demo',
  dependencies: [BaseExtension, SongDocumentExtension, ChordsReactExtension, ToolbarExtension],
  $initialEditorState: (editor: LexicalEditor) => {
    setSong(editor, sampleSong());
  },
});

function sampleSong(): Song {
  return parseChordPro(SAMPLE_CHORDPRO);
}

/** A short fingerprint of the stored document, to compare two states at a glance. */
function hash(text: string): string {
  let value = 5381;
  for (let index = 0; index < text.length; index++) {
    value = ((value << 5) + value + text.charCodeAt(index)) >>> 0;
  }
  return value.toString(16);
}

interface Stored {
  /** The editor state as it would be saved. */
  json: string;
  /** How many times the document has changed. */
  revision: number;
  song: Song | null;
}

/** Tells the page of every change to the document, and hands it the editor. */
function Bridge({
  view,
  onEditor,
  onStored,
}: {
  view: ViewSettings;
  onEditor: (editor: LexicalEditor) => void;
  onStored: (update: (current: Stored) => Stored) => void;
}): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => onEditor(editor), [editor, onEditor]);

  // The view of the page is the view of the editor. Nothing is written to the document.
  useEffect(() => setChordsView(editor, view), [editor, view]);

  useEffect(() => {
    const read = () => {
      const json = JSON.stringify(editor.getEditorState().toJSON());
      onStored((current) =>
        current.json === json
          ? current
          : { json, revision: current.revision + 1, song: getSong(editor) }
      );
    };
    read();
    return editor.registerUpdateListener(read);
  }, [editor, onStored]);

  return null;
}

const PLACEHOLDER = [
  'Paste ChordPro here, for example:',
  '{title: Morning shift}',
  '{key: Am}',
  '{start_of_verse: Verse 1}',
  '[Am]Coffee [G]steams on the [Am]quay',
  '{end_of_verse}',
  '',
  'Chords written on their own lines above the lyrics work too.',
].join('\n');

export function App(): JSX.Element {
  const editorRef = useRef<LexicalEditor | null>(null);
  const [stored, setStored] = useState<Stored>({ json: '', revision: 0, song: null });
  const [view, setView] = useState<ViewSettings>(DEFAULT_VIEW);
  const [mode, setMode] = useState<'edit' | 'read'>('edit');
  const [playing, setPlaying] = useState(() => location.search.includes('play'));
  const [panel, setPanel] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');

  const onEditor = useCallback((editor: LexicalEditor) => {
    editorRef.current = editor;
  }, []);
  const stopPlaying = useCallback(() => setPlaying(false), []);

  const song = stored.song;
  const meta: SongMeta = song?.meta ?? {};
  const shown = useMemo(() => (meta.key ? shownKey(meta.key, view) : '—'), [meta.key, view]);

  // The key is stored in English names, like the chords, and is typed and
  // shown in the notation of the view: with H and B, a typed `H` is stored
  // as `B`. `typedKey` is what is being typed, until the field is left.
  const [typedKey, setTypedKey] = useState<string | null>(null);
  const storedKeyShown = meta.key
    ? shownKey(meta.key, { transpose: 0, capo: 0, notation: view.notation })
    : '';
  const keyIsValid =
    typedKey === null || typedKey.trim() === '' || toStoredKey(typedKey, view.notation) !== null;

  /** Changes the title or the facts of the song, which are stored on its node. */
  const editSong = (change: (title: string, meta: SongMeta) => [string, SongMeta]) => {
    editorRef.current?.update(() => {
      const node = $getSongNodes()[0];
      if (!node) return;
      const [title, next] = change(node.getTitle(), node.getMeta());
      node.setTitle(title).setMeta(next);
    });
  };

  const replaceSong = (next: Song) => {
    const editor = editorRef.current;
    if (editor) setSong(editor, next);
  };

  const importText = () => {
    // Directives or chords in brackets make it ChordPro; else chords stand above the lyrics.
    const chordPro = /^\s*\{[^}]+\}\s*$/m.test(text) || /\[[^\]\s]+\]/.test(text);
    const parsed = chordPro ? parseChordPro(text) : parseChordsOverLyrics(text);
    if (parsed.sections.length === 0) {
      setNote('Found no song in the text.');
      return;
    }
    const symbols = [...chordSymbols(parsed), ...(parsed.meta.key ? [parsed.meta.key] : [])];
    let notation: Notation | null = detectNotation(symbols);
    if (!notation && hasBareB(parsed)) {
      // A bare B is B natural in English notation and B flat in Nordic: only the writer knows.
      const english = window.confirm(
        'The song has a B chord, but no H and no Bb.\nOK: B is B natural (English).\nCancel: B is B flat (Nordic).'
      );
      notation = english ? 'english' : 'nordic';
    }
    const imported = importNotation(parsed, notation ?? 'english');
    replaceSong({ ...imported, title: imported.title || 'Untitled' });
    if (notation === 'nordic') setView((current) => ({ ...current, notation: 'nordic' }));
    const read = notation ? `, read as ${notation === 'nordic' ? 'H and B' : 'B and Bb'}` : '';
    setNote(`Imported ${imported.sections.length} sections${read}.`);
  };

  const exportText = () => {
    if (!song) return;
    setText(formatChordPro(song));
    setNote('Exported as the song is stored, without transposition or capo.');
  };

  const reset = () => {
    replaceSong(sampleSong());
    setView(DEFAULT_VIEW);
    setNote('Back to the sample song.');
  };

  return (
    <>
      {/* The editor stays mounted under play mode: it holds the song. */}
      <div className="demo-page" hidden={playing && song !== null}>
        <header className="demo-bar">
          <h1>Scribo Chords</h1>
          <span className="demo-space" />
          <span
            className="demo-revision"
            data-testid="stored"
            data-revision={stored.revision}
            data-hash={hash(stored.json)}
          >
            Revision {stored.revision} · {hash(stored.json)}
          </span>
          <div className="demo-tabs" role="tablist" aria-label="Mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'edit'}
              onClick={() => setMode('edit')}
            >
              Edit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'read'}
              onClick={() => setMode('read')}
            >
              Read
            </button>
          </div>
          <button
            type="button"
            className="demo-button"
            aria-expanded={panel}
            onClick={() => setPanel(!panel)}
          >
            ChordPro
          </button>
          <button
            type="button"
            className="demo-button demo-primary"
            disabled={!song}
            onClick={() => setPlaying(true)}
          >
            Play
          </button>
        </header>

        {panel && (
          <section className="demo-panel" aria-label="ChordPro">
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              placeholder={PLACEHOLDER}
              aria-label="ChordPro text"
            />
            <div className="demo-actions">
              <button type="button" className="demo-button demo-primary" onClick={importText}>
                Import (replaces the song)
              </button>
              <button type="button" className="demo-button" onClick={exportText}>
                Get ChordPro from the song
              </button>
              <button type="button" className="demo-button" onClick={reset}>
                Reset
              </button>
              <output className="demo-note">{note}</output>
            </div>
          </section>
        )}

        <main className="demo-sheet">
          <input
            className="demo-title"
            aria-label="Song title"
            value={song?.title ?? ''}
            onChange={(event) => editSong((_title, current) => [event.target.value, current])}
          />
          <div className="demo-facts">
            <label>
              <span>Key</span>
              <input
                aria-label="Key"
                aria-invalid={!keyIsValid}
                value={typedKey ?? storedKeyShown}
                placeholder="G"
                size={5}
                onChange={(event) => {
                  const typed = event.target.value;
                  setTypedKey(typed);
                  // While the text is no key, as halfway through typing one,
                  // the stored key is left as it is.
                  const key = typed.trim() === '' ? '' : toStoredKey(typed, view.notation);
                  if (key === null) return;
                  editSong((title, current) => {
                    const { key: _key, ...rest } = current;
                    return [title, key ? { ...rest, key } : rest];
                  });
                }}
                onBlur={() => setTypedKey(null)}
              />
            </label>
            <ViewControls view={view} onChange={setView} />
            <span className="demo-shown-key" data-testid="shown-key">
              Shown in {shown}
            </span>
          </div>

          <LexicalExtensionComposer extension={songEditor} contentEditable={null}>
            <Bridge view={view} onEditor={onEditor} onStored={setStored} />
            <div hidden={mode !== 'edit'}>
              <div className="demo-tools">
                <Toolbar />
                <SectionButtons />
                <ChordPalette />
              </div>
              <ContentEditable className="demo-editor" aria-label="Song" />
            </div>
          </LexicalExtensionComposer>
          {mode === 'read' && song && <SongReader song={song} view={view} header={false} />}
        </main>

        <p className="demo-hint">
          Type [Am] in a line to make a chord, or click a chord to change it. Transpose, capo and
          notation change what is shown, never what is stored: watch the revision stay as it is.
        </p>
        <details className="demo-stored">
          <summary>The stored document</summary>
          <pre data-testid="stored-json">{stored.json}</pre>
        </details>
      </div>
      {playing && song && (
        <PlayMode song={song} view={view} onViewChange={setView} onClose={stopPlaying} />
      )}
    </>
  );
}
