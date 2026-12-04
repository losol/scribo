import { $findMatchingParent } from '@lexical/utils';
import { $getSelection, $isRangeSelection, $isRootOrShadowRoot, type LexicalNode } from 'lexical';

/**
 * Inserts a block after the block the selection is in, as the callout and
 * schedule buttons do. When the selection sits on the root itself, as it does
 * right after a schedule item is inserted, the block goes in at the
 * selection's place among the root's children instead.
 *
 * @returns Whether a block was inserted; false without a range selection.
 */
export function $insertBlockAfterSelection(block: LexicalNode): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;

  const anchor = selection.anchor.getNode();
  if ($isRootOrShadowRoot(anchor)) {
    const before = anchor.getChildAtIndex(selection.anchor.offset - 1);
    if (before) {
      before.insertAfter(block);
    } else {
      const first = anchor.getFirstChild();
      if (first) first.insertBefore(block);
      else anchor.append(block);
    }
    return true;
  }

  const topLevel =
    $findMatchingParent(anchor, (node) => {
      const parent = node.getParent();
      return parent !== null && $isRootOrShadowRoot(parent);
    }) ?? anchor;
  topLevel.insertAfter(block);
  return true;
}
