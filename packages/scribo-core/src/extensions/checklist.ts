import { $isListItemNode, $isListNode, CheckListExtension, ListItemNode } from '@lexical/list';
import { $getNearestNodeOfType } from '@lexical/utils';
import {
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  defineExtension,
  type LexicalCommand,
  type LexicalNode,
  type NodeKey,
} from 'lexical';
import { CHECKLIST_EXTENSION_NAME } from '../names.js';
import { toolbarItem, toolbarItems } from '../toolbar.js';
import { $getSelectedListType, ListsExtension, TOGGLE_LIST_COMMAND } from './list.js';

/**
 * Ticks or unticks a checklist item: the one with the given node key, or the
 * one the selection starts in. It also works in a read-only editor, where
 * clicking an item does nothing.
 */
export const TOGGLE_CHECKLIST_ITEM_COMMAND: LexicalCommand<NodeKey | undefined> = createCommand(
  'SCRIBO_TOGGLE_CHECKLIST_ITEM_COMMAND'
);

function $isChecklistItem(node: LexicalNode | null | undefined): node is ListItemNode {
  if (!$isListItemNode(node)) {
    return false;
  }
  const list = node.getParent();
  // An item that only holds a nested list is the nesting, not an item.
  return $isListNode(list) && list.getListType() === 'check' && !$isListNode(node.getFirstChild());
}

/** The checklist item the selection starts in, or null outside a checklist. */
export function $getSelectedChecklistItem(): ListItemNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) {
    return null;
  }
  const item = $getNearestNodeOfType<ListItemNode>(selection.anchor.getNode(), ListItemNode);
  return $isChecklistItem(item) ? item : null;
}

export const CHECKLIST_ITEM = toolbarItem({
  id: 'check',
  group: 'block',
  order: 35,
  label: 'Checklist',
  icon: 'check-list',
  command: TOGGLE_LIST_COMMAND,
  payload: 'check',
  $isActive: () => $getSelectedListType() === 'check',
});

/**
 * Checklists: Lexical's check list on top of the lists entry, a toolbar item,
 * a command to tick an item and, with the Markdown extension, `- [ ]` and
 * `- [x]`, also while typing.
 */
export const ChecklistExtension = defineExtension({
  name: CHECKLIST_EXTENSION_NAME,
  dependencies: [ListsExtension, CheckListExtension],
  peerDependencies: [toolbarItems(CHECKLIST_ITEM)],
  register(editor) {
    return editor.registerCommand(
      TOGGLE_CHECKLIST_ITEM_COMMAND,
      (key) => {
        const item = key === undefined ? $getSelectedChecklistItem() : $getNodeByKey(key);
        if (!$isChecklistItem(item)) {
          return false;
        }
        item.toggleChecked();
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
