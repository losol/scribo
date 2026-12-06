import { toolbarItem } from '@eventuras/scribo-core';
import type { ViewKind } from '@eventuras/scribo-music-core/score';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createNodeSelection,
  $createParagraphNode,
  $getSelection,
  $isNodeSelection,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $setSelection,
  createCommand,
  type LexicalCommand,
  type LexicalNode,
  type NodeKey,
} from 'lexical';
import { $createNotationNode, $isNotationNode, type NotationNode } from './nodes.js';

/** What a new block starts with when no source is given: one bar of four quarters. */
export const DEFAULT_NOTATION_SOURCE = '4/4 | q q q q';

/** A block to insert: its source and, if it asks for one, its view. */
export interface NotationInsert {
  source: string;
  view?: ViewKind | null;
}

/**
 * Inserts a notation block after the top-level block the selection is in, and
 * opens its source to be edited. The payload is the source, or the source and
 * the view; without one the block starts with the extension's default source.
 */
export const INSERT_NOTATION_COMMAND: LexicalCommand<string | NotationInsert | undefined> =
  createCommand('SCRIBO_INSERT_NOTATION_COMMAND');

/**
 * Opens the source of a notation block to be edited: the block of the given
 * key, or the one block of a node selection. Returns false when there is no
 * such block or the editor is read-only.
 */
export const EDIT_NOTATION_COMMAND: LexicalCommand<NodeKey | undefined> = createCommand(
  'SCRIBO_EDIT_NOTATION_COMMAND'
);

/** The notation block the selection holds, alone, as a node selection; or null. */
export function $getSelectedNotationNode(): NotationNode | null {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return null;
  const nodes = selection.getNodes();
  const [node] = nodes;
  return nodes.length === 1 && $isNotationNode(node) ? node : null;
}

/** Selects a node as a node selection, the way a click on a block selects it. */
export function $selectNode(node: LexicalNode): void {
  const selection = $createNodeSelection();
  selection.add(node.getKey());
  $setSelection(selection);
}

/**
 * Puts a block in the document where an insert at the selection goes: in
 * place of an empty paragraph, else after the top-level block the selection
 * is in, or at the root's offset. A paragraph follows a block that would be
 * last, so there is a line to write on after it.
 */
function $placeBlock(node: NotationNode): boolean {
  const selection = $getSelection();
  if ($isNodeSelection(selection)) {
    const [selected] = selection.getNodes();
    const topLevel = selected
      ? ($findMatchingParent(selected, (candidate) => {
          const parent = candidate.getParent();
          return parent !== null && $isRootOrShadowRoot(parent);
        }) ?? selected)
      : null;
    if (!topLevel) return false;
    topLevel.insertAfter(node);
  } else if ($isRangeSelection(selection)) {
    const anchor = selection.anchor.getNode();
    if ($isRootOrShadowRoot(anchor)) {
      // The offset counts the blocks before the caret: the block goes before
      // the one at the offset, and last when there is none.
      const next = anchor.getChildAtIndex(selection.anchor.offset);
      if (next) next.insertBefore(node);
      else anchor.append(node);
    } else {
      const topLevel =
        $findMatchingParent(anchor, (candidate) => {
          const parent = candidate.getParent();
          return parent !== null && $isRootOrShadowRoot(parent);
        }) ?? anchor;
      // An empty paragraph gives its place to the block.
      if (topLevel.getType() === 'paragraph' && topLevel.getTextContentSize() === 0) {
        topLevel.replace(node);
      } else {
        topLevel.insertAfter(node);
      }
    }
  } else {
    return false;
  }
  if (node.getNextSibling() === null) node.insertAfter($createParagraphNode());
  $selectNode(node);
  return true;
}

/**
 * Inserts a notation block at the selection (see {@link INSERT_NOTATION_COMMAND})
 * and selects it. Returns the block, or null when there is no selection to
 * insert at.
 */
export function $insertNotation(source: string, view: ViewKind | null = null): NotationNode | null {
  const node = $createNotationNode(source, view);
  return $placeBlock(node) ? node : null;
}

/**
 * Puts a notation block in place of a block, as a Markdown shortcut does, and
 * selects it.
 */
export function $replaceWithNotation(block: LexicalNode, source: string): NotationNode {
  const node = $createNotationNode(source);
  block.replace(node);
  if (node.getNextSibling() === null) node.insertAfter($createParagraphNode());
  $selectNode(node);
  return node;
}

export const NOTATION_ITEM = toolbarItem({
  id: 'notation',
  group: 'insert',
  label: 'Notation',
  icon: 'notation',
  command: INSERT_NOTATION_COMMAND,
});
