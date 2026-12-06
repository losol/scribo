import { $createTextNode, $getState, $setState, createState, type TextNode } from 'lexical';
import { LITERAL_STATE_KEY } from './serialized.js';

/**
 * Literal brackets: `[Am]` in the lyrics that is text and not a chord, as in
 * a song read from ChordPro with `\[Am\]`.
 *
 * Text in brackets typed in a song line becomes a chord, and the text
 * transform that does so runs on every text node that changes. Loaded lyrics
 * with brackets would turn into chords at the first edit. So when a song is
 * made into nodes, each run of brackets gets a text node of its own that
 * carries this mark, and the transform leaves marked text alone.
 *
 * The mark is Lexical node state, holding the bracket text it stands for. It
 * is stored in the JSON of the text node (`"$": { "chordsLiteral": "[Am]" }`),
 * and a marked node is not merged with the plain text beside it.
 *
 * What an edit does:
 *
 * - Text typed in the line outside the marked node is plain: `[G]` typed
 *   there is a chord.
 * - Text typed at the edge of the marked node, where the caret stands in it,
 *   is cut off as plain text, so a chord typed right after `[Am]` is a chord
 *   too.
 * - An edit between the brackets keeps the text literal: `[Am]` made into
 *   `[Am7]` is still text.
 * - With a bracket deleted, nothing is left to protect and the text is plain
 *   again. Typing the bracket back is typing a chord.
 */
const literalState = createState(LITERAL_STATE_KEY, {
  parse: (value) => (typeof value === 'string' ? value : ''),
});

/** Text in brackets, as the chord transform sees it. */
const BRACKETS = /\[[^\][]+\]/;

/** A text node of brackets that stay text in a song line: `[sic]`, `[Am]`. */
export function $createLiteralTextNode(text: string): TextNode {
  return $setState($createTextNode(text), literalState, text);
}

/** Whether the brackets of a text node are kept as text and never made chords. */
export function $isLiteralText(node: TextNode): boolean {
  return $getState(node, literalState) !== '';
}

/**
 * Keeps the mark of a text node to its brackets, after an edit. For the text
 * transform: returns whether the node is literal, and so not to be read for
 * chords.
 */
export function $keepLiteralText(node: TextNode): boolean {
  let literal = $getState(node, literalState);
  if (literal === '') return false;
  const text = node.getTextContent();
  if (text === literal) return true;

  let start = text.indexOf(literal);
  if (start === -1) {
    // Edited between the brackets: what is in brackets now is the literal.
    const edited = BRACKETS.exec(text);
    if (!edited) {
      // No brackets left: plain text, to be merged with the text beside it.
      $setState(node, literalState, '');
      return false;
    }
    literal = edited[0];
    start = edited.index;
  }
  // Two marked nodes with the same brackets are merged when the text between
  // them goes: every repeat belongs to the literal.
  let end = start + literal.length;
  while (text.startsWith(literal, end)) end += literal.length;

  // What was typed before or after the brackets is plain text, in nodes of
  // its own. They are new, so the transform reads them in turn.
  const cuts = [start, end].filter((offset) => offset > 0 && offset < text.length);
  const pieces = cuts.length > 0 ? node.splitText(...cuts) : [node];
  pieces.forEach((piece, index) => {
    $setState(piece, literalState, index === (start > 0 ? 1 : 0) ? text.slice(start, end) : '');
  });
  return true;
}
