import type { Notation } from '@eventuras/scribo-music-core/song';
import { createContext, useContext, useMemo } from 'react';
import type { NamedSectionKind } from '../commands.js';

/**
 * Every word the components show or read aloud. The defaults are English;
 * give other words through a component's `labels` or, for all components
 * under it, through {@link ChordsLabelsContext}.
 */
export interface ChordsLabels {
  /** The name of the field a chord is edited in. */
  chord: string;
  /** The hint on a chord that can be clicked to edit it. */
  editChord: string;
  /** The name of the chord palette, given the key it shows. */
  chordsInKey: (key: string) => string;
  /** The text before the section buttons. */
  newSection: string;
  /** The text of a section button, given the section's word. */
  addSection: (section: string) => string;
  /**
   * The section words. `SectionButtons` writes the ones it is given to its
   * editor, where the headings of new sections take them from; see
   * `setSectionLabels`. Without any, the buttons show the editor's words.
   */
  sections: Record<NamedSectionKind, string>;
  transpose: string;
  transposeDown: string;
  transposeUp: string;
  /** The name of the readout of how far the song is transposed. */
  transposed: string;
  capo: string;
  noCapo: string;
  capoFret: (fret: number) => string;
  /** The name of the choice between H and B. */
  notation: string;
  /** A hint for each notation. */
  notations: Record<Notation, string>;
  key: (key: string) => string;
  tempo: (beatsPerMinute: number) => string;
  /** The heading of a chorus without a label of its own. */
  chorus: string;
  /** Shown where a song says the chorus comes again. */
  chorusRepeats: string;
  back: string;
  start: string;
  stop: string;
  autoscroll: string;
  speed: (level: number) => string;
  speedSlider: string;
  slower: string;
  faster: string;
  textSize: string;
  smallerText: string;
  largerText: string;
  screenStaysOn: string;
  screenMayTurnOff: string;
  /** The name of the scrolling lyrics in play mode. */
  lyrics: string;
}

export const DEFAULT_LABELS: ChordsLabels = {
  chord: 'Chord',
  editChord: 'Click to change the chord',
  chordsInKey: (key) => `Chords in ${key}`,
  newSection: 'New section',
  addSection: (section) => `+ ${section}`,
  sections: { verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', tab: 'Tab' },
  transpose: 'Transpose',
  transposeDown: 'Transpose down',
  transposeUp: 'Transpose up',
  transposed: 'Transposed',
  capo: 'Capo',
  noCapo: 'None',
  capoFret: (fret) => `Capo ${fret}`,
  notation: 'Notation',
  notations: {
    mixed: 'H and Bb',
    nordic: 'H and B',
    english: 'B and Bb',
  },
  key: (key) => `Key ${key}`,
  tempo: (beatsPerMinute) => `${beatsPerMinute} BPM`,
  chorus: 'Chorus',
  chorusRepeats: 'The chorus is repeated',
  back: 'Back',
  start: 'Start',
  stop: 'Stop',
  autoscroll: 'Autoscroll',
  speed: (level) => `Speed ${level}`,
  speedSlider: 'Speed',
  slower: 'Slower',
  faster: 'Faster',
  textSize: 'Text size',
  smallerText: 'Smaller text',
  largerText: 'Larger text',
  screenStaysOn: 'The screen stays on',
  screenMayTurnOff: 'The screen may turn off',
  lyrics: 'Lyrics. Tap to start or stop scrolling.',
};

/** Labels for every chords component below the provider, the chord chips of an editor included. */
export const ChordsLabelsContext = createContext<Partial<ChordsLabels>>({});

/** The labels for a component: the defaults, then the context's, then its own. */
export function useLabels(own?: Partial<ChordsLabels>): ChordsLabels {
  const context = useContext(ChordsLabelsContext);
  return useMemo(() => ({ ...DEFAULT_LABELS, ...context, ...own }), [context, own]);
}
