/**
 * The React side of the chords extension: the chord chip an editor draws its
 * chords with, the pieces of a song editor's toolbar, and a reader and a play
 * mode that are drawn from the song model without an editor.
 */
export { ChordChip, type ChordChipProps } from './chord-chip';
export { ChordsReactExtension, decorateChordWithChip } from './extension';
export { useChordsView, useSong, useSongKey } from './hooks';
export { type ChordsLabels, ChordsLabelsContext, DEFAULT_LABELS } from './labels';
export {
  ChordPalette,
  type ChordPaletteProps,
  paletteChords,
  SectionButtons,
  type SectionButtonsProps,
} from './palette';
export { PlayMode, type PlayModeProps, scrollSpeed } from './play-mode';
export {
  SongReader,
  type SongReaderProps,
  songFacts,
  type WordPiece,
  wordGroups,
} from './reader';
export {
  ChordsViewControls,
  formatShift,
  NOTATION_NAMES,
  ViewControls,
  type ViewControlsProps,
} from './view-controls';
