import { configExtension, defineExtension } from 'lexical';
import { type ChordDecoration, ChordsExtension } from '../extension.js';
import { CHORDS_REACT_EXTENSION_NAME } from '../names.js';
import { ChordChip } from './chord-chip.js';

/** The chords extension's `decorateChord` for React: a chord drawn as a {@link ChordChip}. */
export function decorateChordWithChip(chord: ChordDecoration) {
  return <ChordChip editor={chord.editor} nodeKey={chord.nodeKey} symbol={chord.symbol} />;
}

/**
 * The chords extension, with its chords drawn by React as chord chips. Mount
 * the editor with Lexical's `LexicalExtensionComposer`, which renders the
 * decorations of its nodes.
 *
 * The chord node itself knows no React. Its `decorate` asks the chords
 * extension of its editor for the `decorateChord` setting, and this extension
 * sets it. To draw chords with a component of your own, set it yourself:
 * `configExtension(ChordsExtension, { decorateChord: (chord) => <MyChord {...chord} /> })`.
 *
 * ```tsx
 * const editor = defineExtension({
 *   name: 'my-song-editor',
 *   dependencies: [BaseExtension, ChordsReactExtension],
 * });
 *
 * <LexicalExtensionComposer extension={editor} />
 * ```
 */
export const ChordsReactExtension = defineExtension({
  name: CHORDS_REACT_EXTENSION_NAME,
  dependencies: [configExtension(ChordsExtension, { decorateChord: decorateChordWithChip })],
});
