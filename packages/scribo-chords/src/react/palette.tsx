import {
  type DiatonicChord,
  diatonicChords,
  preferFlatsFor,
  shownChord,
  transposeKey,
  type ViewSettings,
} from '@eventuras/scribo-music-core/song';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { type JSX, useContext, useLayoutEffect } from 'react';
import {
  INSERT_CHORD_COMMAND,
  INSERT_SONG_SECTION_COMMAND,
  type NamedSectionKind,
} from '../commands.js';
import { getSectionLabelsSignal, setSectionLabels } from '../extension.js';
import { useChordsView, useEditorValue, useSignalValue, useSongKey } from './hooks.js';
import { type ChordsLabels, ChordsLabelsContext, useLabels } from './labels.js';

/**
 * The seven chords of a stored key as they are shown under view settings: the
 * chords of the key the song sounds or is fingered in, named in the view's
 * notation. Empty when the text is no key.
 */
export function paletteChords(key: string, view: ViewSettings): DiatonicChord[] {
  const shown = transposeKey(key, view.transpose - view.capo);
  const preferFlats = preferFlatsFor(shown);
  return diatonicChords(shown).map(({ symbol, numeral }) => ({
    symbol: shownChord(symbol, { transpose: 0, capo: 0, notation: view.notation, preferFlats }),
    numeral,
  }));
}

export interface ChordPaletteProps {
  /** The stored key to show chords for. Without it, the key of the song the selection is in. */
  songKey?: string;
  labels?: Partial<ChordsLabels>;
}

/**
 * A button for each chord of the song's key; a click inserts the chord at the
 * selection. The chords follow the editor's view settings, as the chord chips
 * do. Draws nothing for a song without a key. Use it inside the editor's
 * composer.
 */
export function ChordPalette({ songKey, labels: own }: ChordPaletteProps): JSX.Element | null {
  const [editor] = useLexicalComposerContext();
  const labels = useLabels(own);
  const [view] = useChordsView();
  const selectedKey = useSongKey();
  const editable = useEditorValue(editor, isEditable);
  const key = songKey ?? selectedKey;
  if (!key) return null;
  const chords = paletteChords(key, view);
  if (chords.length === 0) return null;
  const shownKey = chords[0]?.symbol ?? key;
  return (
    <div className="scribo-chords-palette" role="group" aria-label={labels.chordsInKey(shownKey)}>
      {chords.map(({ symbol, numeral }) => (
        <button
          key={numeral}
          type="button"
          className="scribo-chords-palette-chord"
          disabled={!editable}
          // Keeps the editor's selection, which is where the chord goes.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(INSERT_CHORD_COMMAND, symbol)}
        >
          <b>{symbol}</b>
          <i>{numeral}</i>
        </button>
      ))}
    </div>
  );
}

function isEditable(editor: { isEditable(): boolean }): boolean {
  return editor.isEditable();
}

export interface SectionButtonsProps {
  /** The kinds to offer, in order. */
  kinds?: readonly NamedSectionKind[];
  labels?: Partial<ChordsLabels>;
}

const DEFAULT_KINDS: readonly NamedSectionKind[] = ['verse', 'chorus', 'bridge'];

/**
 * A button for each kind of section; a click adds a heading and an empty line
 * after the block the selection is in. Use it inside the editor's composer.
 *
 * A button shows the word the new heading gets. The words are the editor's,
 * see `setSectionLabels`: `sections` of the labels, given to the component or
 * through the labels context, are written to the editor, so a change of
 * language reaches the headings of new sections without a new editor. Labels
 * that name no sections leave the editor's words as they are. Words set on
 * the editor later, with `setSectionLabels`, show on the buttons too; the
 * labels are written again only when they change.
 */
export function SectionButtons({
  kinds = DEFAULT_KINDS,
  labels: own,
}: SectionButtonsProps): JSX.Element {
  const [editor] = useLexicalComposerContext();
  const labels = useLabels(own);
  // The words the caller gave, and not the defaults of the labels.
  const fromContext = useContext(ChordsLabelsContext).sections;
  const given = own?.sections ?? fromContext;
  // Written before the page is painted, so the buttons never show stale words.
  useLayoutEffect(() => {
    if (given) setSectionLabels(editor, given);
  }, [editor, given]);
  // Only the editor's words are shown: what was given is in them, and so is
  // what `setSectionLabels` changed since.
  const words = useSignalValue(getSectionLabelsSignal(editor));
  const editable = useEditorValue(editor, isEditable);
  return (
    <div className="scribo-chords-sections" role="group" aria-label={labels.newSection}>
      {kinds.map((kind) => (
        <button
          key={kind}
          type="button"
          className="scribo-chords-section-button"
          data-kind={kind}
          disabled={!editable}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.dispatchCommand(INSERT_SONG_SECTION_COMMAND, kind)}
        >
          {labels.addSection(words[kind])}
        </button>
      ))}
    </div>
  );
}
