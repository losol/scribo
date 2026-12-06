/**
 * The React side of the notation package: `ScoreView`, which draws a part as
 * SVG with no editor, the glyphs it draws with, and the block an editor draws
 * its notation blocks with. Nothing here needs `@lexical/react`.
 */
export { BASS_CLEF, CLEF_STROKE, TREBLE_CLEF } from './clef-paths';
export { decorateNotationWithBlock, NotationReactExtension } from './extension';
export {
  ACCIDENTALS,
  FLAG_GAP,
  FLAG_PATH,
  GLYPH_STROKE,
  HEAD_TILT,
  halfHeadPath,
  RESTS,
  wholeHeadPath,
} from './glyph-paths';
export { useEditable, useSignalValue } from './hooks';
export {
  DEFAULT_NOTATION_LABELS,
  type NotationLabels,
  NotationLabelsContext,
  type NotationMarkFacts,
  useNotationLabels,
} from './labels';
export { NotationBlock, type NotationBlockProps } from './notation-block';
export { GlyphShape, type NoteMark, ScoreView, type ScoreViewProps } from './score-view';
