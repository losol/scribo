/**
 * The React side of the notation package: `ScoreView`, which draws a part as
 * SVG with no editor, the glyphs it draws with, and the block an editor draws
 * its notation blocks with. Nothing here needs `@lexical/react`.
 */
export { BASS_CLEF, CLEF_STROKE, TREBLE_CLEF } from './clef-paths.js';
export { decorateNotationWithBlock, NotationReactExtension } from './extension.js';
export {
  ACCIDENTALS,
  FLAG_GAP,
  FLAG_PATH,
  GLYPH_STROKE,
  HEAD_TILT,
  halfHeadPath,
  RESTS,
  wholeHeadPath,
} from './glyph-paths.js';
export { useEditable, useSignalValue } from './hooks.js';
export {
  DEFAULT_NOTATION_LABELS,
  type NotationLabels,
  NotationLabelsContext,
  type NotationMarkFacts,
  useNotationLabels,
} from './labels.js';
export { NotationBlock, type NotationBlockProps } from './notation-block.js';
export { GlyphShape, type NoteMark, ScoreView, type ScoreViewProps } from './score-view.js';
