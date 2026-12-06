import { annotationText, isAnnotation, shownChord } from '@eventuras/scribo-music-core/song';
import { $getNodeByKey, type EditorState, type LexicalEditor, type NodeKey } from 'lexical';
import { type JSX, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { $retypeChord } from '../commands.js';
import { getChordsView, getChordsViewSignal } from '../extension.js';
import { $getSongNodeOf, $songPrefersFlats } from '../songs.js';
import { useEditorValue, useSignalValue } from './hooks.js';
import { type ChordsLabels, useLabels } from './labels.js';

function readEditable(editor: LexicalEditor): boolean {
  return editor.isEditable();
}

/**
 * The spellings already worked out for a state of the document, by song and
 * shift. Every chip of a song asks the same question after every update, and
 * for a song without a key the answer takes a look at all of its chords: this
 * way they are looked at once for each state, not once for each chip. A state
 * that is committed does not change, and the entry goes when the state does.
 */
const spellings = new WeakMap<EditorState, Map<string, boolean>>();

/** Whether the song a chord is in is spelled with flats when moved by `shift`. */
function songPrefersFlats(editor: LexicalEditor, nodeKey: NodeKey, shift: number): boolean {
  const state = editor.getEditorState();
  return state.read(
    () => {
      const node = $getNodeByKey(nodeKey);
      const song = node ? $getSongNodeOf(node) : null;
      if (!song) return false;
      let known = spellings.get(state);
      if (!known) {
        known = new Map();
        spellings.set(state, known);
      }
      const id = `${song.getKey()} ${shift}`;
      let flats = known.get(id);
      if (flats === undefined) {
        flats = $songPrefersFlats(song, shift);
        known.set(id, flats);
      }
      return flats;
    },
    { editor }
  );
}

export interface ChordChipProps {
  editor: LexicalEditor;
  nodeKey: NodeKey;
  /** The stored symbol of the chord. */
  symbol: string;
  labels?: Partial<ChordsLabels>;
}

/**
 * A chord in the editor: the label raised above the lyric line. It shows the
 * stored chord under the editor's view settings (transposed, with a capo, in
 * a notation), and clicking it edits the chord in place. What is typed is read
 * the way it is shown.
 */
export function ChordChip({ editor, nodeKey, symbol, labels: own }: ChordChipProps): JSX.Element {
  const labels = useLabels(own);
  const view = useSignalValue(getChordsViewSignal(editor));
  const editable = useEditorValue(editor, readEditable);
  const shift = view.transpose - view.capo;
  // The spelling follows the song the chord is in: its key, moved by the view.
  const readPrefersFlats = useCallback(
    (current: LexicalEditor) => songPrefersFlats(current, nodeKey, shift),
    [nodeKey, shift]
  );
  const preferFlats = useEditorValue(editor, readPrefersFlats);

  const annotation = isAnnotation(symbol);
  const shown = annotation ? symbol : shownChord(symbol, { ...view, preferFlats });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(shown);
  const input = useRef<HTMLInputElement>(null);

  const shownText = annotation ? annotationText(symbol) : shown;
  // Whether the field is open, known at once and not at the next render.
  const open = useRef(false);
  const stop = () => {
    open.current = false;
    setEditing(false);
    editor.focus();
  };
  const commit = (value: string) => {
    // Giving the focus back to the editor blurs the field, which commits once more.
    if (!open.current) return;
    stop();
    // A chord that was not retyped is left as it is stored.
    if (value.trim() === shownText) return;
    // An annotation stays one, whether or not its star is typed again.
    const typed = annotation && value.trim() && !value.trim().startsWith('*') ? `*${value}` : value;
    editor.update(() => $retypeChord(nodeKey, typed, getChordsView(editor)));
  };
  const keys = useRef({ commit, stop });
  keys.current = { commit, stop };

  useLayoutEffect(() => {
    const field = input.current;
    if (!editing || !field) return;
    field.focus();
    field.select();
    // The field is inside the editor's element, where Lexical listens for
    // keys: Enter would also break the line the chord is in, and Ctrl+Z would
    // undo in the document. The keys are handled here, on the field itself,
    // and go no further. React's own handlers sit above the editor's and
    // would be too late.
    const onKeyDown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        keys.current.commit(field.value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        keys.current.stop();
      }
    };
    field.addEventListener('keydown', onKeyDown);
    return () => field.removeEventListener('keydown', onKeyDown);
  }, [editing]);

  return (
    <span className="scribo-chords-chip-wrap" data-annotation={annotation || undefined}>
      {editing ? (
        <input
          ref={input}
          className="scribo-chords-chip-input"
          value={draft}
          size={Math.max(2, draft.length)}
          aria-label={labels.chord}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => commit(draft)}
        />
      ) : (
        <span
          className="scribo-chords-chip"
          role={editable ? 'button' : undefined}
          title={editable ? labels.editChord : undefined}
          // Keeps the editor's selection where it is.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (!editable) return;
            setDraft(shownText);
            open.current = true;
            setEditing(true);
          }}
        >
          {shownText}
        </span>
      )}
    </span>
  );
}
