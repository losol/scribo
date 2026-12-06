import type { Notation, ViewSettings } from '@eventuras/scribo-music-core/song';
import type { JSX } from 'react';
import { useChordsView } from './hooks.js';
import { Icon } from './icons.js';
import { type ChordsLabels, useLabels } from './labels.js';

/** What each notation is called on its button: how it writes B natural and B flat. */
export const NOTATION_NAMES: Record<Notation, string> = {
  mixed: 'H / Bb',
  nordic: 'H / B',
  english: 'B / Bb',
};

const NOTATIONS: readonly Notation[] = ['mixed', 'nordic', 'english'];

/** A number of semitones as text: `±0`, `+2`, `−3`. */
export function formatShift(semitones: number): string {
  if (semitones === 0) return '±0';
  return semitones > 0 ? `+${semitones}` : `−${Math.abs(semitones)}`;
}

export interface ViewControlsProps {
  view: ViewSettings;
  onChange: (view: ViewSettings) => void;
  /** Whether a capo can be chosen. */
  capo?: boolean;
  /** The highest fret a capo can be put on. */
  maxCapo?: number;
  /** The notations to choose between; none hides the choice. */
  notations?: readonly Notation[];
  labels?: Partial<ChordsLabels>;
}

/**
 * Transpose, capo and notation. They are view settings: changing them changes
 * how a song is shown and never the song. This component is controlled, for a
 * reader; {@link ChordsViewControls} is the same bound to an editor.
 */
export function ViewControls({
  view,
  onChange,
  capo = true,
  maxCapo = 7,
  notations = NOTATIONS,
  labels: own,
}: ViewControlsProps): JSX.Element {
  const labels = useLabels(own);
  const set = (patch: Partial<ViewSettings>) => onChange({ ...view, ...patch });
  const frets = Array.from({ length: maxCapo + 1 }, (_, fret) => fret);
  return (
    <div className="scribo-chords-view">
      <div className="scribo-chords-view-group" role="group" aria-label={labels.transpose}>
        <span className="scribo-chords-view-label" aria-hidden="true">
          {labels.transpose}
        </span>
        <button
          type="button"
          className="scribo-chords-square"
          aria-label={labels.transposeDown}
          onClick={() => set({ transpose: view.transpose - 1 })}
        >
          <Icon name="minus" />
        </button>
        <output className="scribo-chords-view-value" aria-label={labels.transposed}>
          {formatShift(view.transpose)}
        </output>
        <button
          type="button"
          className="scribo-chords-square"
          aria-label={labels.transposeUp}
          onClick={() => set({ transpose: view.transpose + 1 })}
        >
          <Icon name="plus" />
        </button>
      </div>
      {capo && (
        <label className="scribo-chords-view-group">
          <span className="scribo-chords-view-label">{labels.capo}</span>
          <select
            className="scribo-chords-select"
            value={view.capo}
            onChange={(event) => set({ capo: Number(event.target.value) })}
          >
            {frets.map((fret) => (
              <option key={fret} value={fret}>
                {fret === 0 ? labels.noCapo : labels.capoFret(fret)}
              </option>
            ))}
          </select>
        </label>
      )}
      {notations.length > 0 && (
        <div className="scribo-chords-view-group" role="radiogroup" aria-label={labels.notation}>
          <span className="scribo-chords-view-label" aria-hidden="true">
            {labels.notation}
          </span>
          {notations.map((notation) => (
            <button
              key={notation}
              type="button"
              role="radio"
              aria-checked={view.notation === notation}
              className="scribo-chords-segment"
              title={labels.notations[notation]}
              onClick={() => set({ notation })}
            >
              {NOTATION_NAMES[notation]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * {@link ViewControls} for the editor it is in: they change how the editor
 * shows its chords and leave the document as it is. Use it inside the
 * editor's composer.
 */
export function ChordsViewControls(
  props: Omit<ViewControlsProps, 'view' | 'onChange'>
): JSX.Element {
  const [view, setView] = useChordsView();
  return <ViewControls {...props} view={view} onChange={setView} />;
}
