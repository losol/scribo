import { $isAtNodeEnd } from '@lexical/selection';
import { $findMatchingParent } from '@lexical/utils';
import {
  $getSelection,
  $isRangeSelection,
  $isRootOrShadowRoot,
  type ElementNode,
  type LexicalNode,
  type RangeSelection,
  type TextFormatType,
  type TextNode,
} from 'lexical';

/**
 * The block the selection starts in: the element directly below the root (or
 * below a shadow root, such as a table cell). Null without a range selection.
 */
export function $getSelectedBlock(): LexicalNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) {
    return null;
  }
  const anchorNode = selection.anchor.getNode();
  if (anchorNode.getKey() === 'root') {
    return anchorNode;
  }
  return (
    $findMatchingParent(anchorNode, (node) => {
      const parent = node.getParent();
      return parent !== null && $isRootOrShadowRoot(parent);
    }) ?? anchorNode.getTopLevelElementOrThrow()
  );
}

// $getSelectedNode is Lexical's playground `getSelectedNode`:
// Copyright (c) Meta Platforms, Inc. and affiliates. MIT License.
// https://github.com/facebook/lexical/blob/main/packages/lexical-playground/src/utils/getSelectedNode.ts
/** The node a link or format check should look at for a selection. */
export function $getSelectedNode(selection: RangeSelection): TextNode | ElementNode {
  const anchorNode = selection.anchor.getNode();
  const focusNode = selection.focus.getNode();
  if (anchorNode === focusNode) {
    return anchorNode;
  }
  if (selection.isBackward()) {
    return $isAtNodeEnd(selection.focus) ? anchorNode : focusNode;
  }
  return $isAtNodeEnd(selection.anchor) ? anchorNode : focusNode;
}

/** Whether the selection has a text format, for a toolbar item's `$isActive`. */
export function $selectionHasFormat(format: TextFormatType): boolean {
  const selection = $getSelection();
  return $isRangeSelection(selection) && selection.hasFormat(format);
}
