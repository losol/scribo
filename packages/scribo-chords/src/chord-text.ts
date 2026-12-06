import { $getSelection, $isRangeSelection, $isTextNode, type TextNode } from 'lexical';
import { $keepLiteralText } from './literal.js';
import { $createChordNode, $isSongLineNode } from './nodes.js';
import { $isTabLine } from './songs.js';

/**
 * Turns `[Am]` typed in a song line into a chord node. A node transform for
 * text nodes. The lines of a tab section are left alone, and so are literal
 * brackets: those of a song that was loaded with `[Am]` as text (see
 * `./literal`).
 *
 * `toStored` gets what stands between the brackets and returns the chord to
 * store, or null when it is no chord, and the text then stays as it is. Text
 * with a leading `*` is an annotation and is stored as typed.
 */
export function $transformChordText(
  node: TextNode,
  toStored: (typed: string, node: TextNode) => string | null
): void {
  const line = node.getParent();
  if (!node.isSimpleText() || !$isSongLineNode(line)) return;
  // A tab is kept as written: `[Am]` in it is text, as it is for the reader
  // and in ChordPro.
  if ($isTabLine(line)) return;
  // Brackets loaded as text stay text.
  if ($keepLiteralText(node)) return;
  const text = node.getTextContent();
  const bracket = /\[([^\][]+)\]/g;
  for (let match = bracket.exec(text); match; match = bracket.exec(text)) {
    const typed = (match[1] ?? '').trim();
    const stored = typed.startsWith('*') ? typed : toStored(typed, node);
    if (stored === null || stored === '*') continue;
    const start = match.index;
    const end = start + match[0].length;

    // Whether the caret stands in or right after the brackets, as it does
    // after typing the closing one. It then goes right after the chord.
    const selection = $getSelection();
    const caretInBrackets =
      $isRangeSelection(selection) &&
      selection.isCollapsed() &&
      selection.anchor.key === node.getKey() &&
      selection.anchor.offset > start &&
      selection.anchor.offset <= end;

    const cuts = [start, end].filter((offset) => offset > 0 && offset < text.length);
    const parts = cuts.length > 0 ? node.splitText(...cuts) : [node];
    const target = parts[start > 0 ? 1 : 0];
    if (!target || !$isTextNode(target)) return;
    const chord = $createChordNode(stored);
    target.replace(chord);
    if (caretInBrackets) chord.selectNext(0, 0);
    // The text after the chord is a new, dirty node and is transformed in turn.
    return;
  }
}
