import { getPeerDependencyFromEditor } from '@lexical/extension';
import {
  $isListNode,
  INSERT_CHECK_LIST_COMMAND,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  ListExtension,
  ListNode,
  type ListType,
  REMOVE_LIST_COMMAND,
} from '@lexical/list';
import { $getNearestNodeOfType } from '@lexical/utils';
import {
  $getSelection,
  $isRangeSelection,
  type AnyLexicalExtension,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  defineExtension,
  type LexicalCommand,
} from 'lexical';
import { BaseExtension } from '../base.js';
import { CHECKLIST_EXTENSION_NAME, LISTS_EXTENSION_NAME } from '../names.js';
import { $getSelectedBlock } from '../selection.js';
import { toolbarItem, toolbarItems } from '../toolbar.js';

/**
 * Turns the selected blocks into a list of the given type, or back into
 * paragraphs when they already are one. The `check` type needs the checklist
 * entry, `@eventuras/scribo-core/extensions/checklist`, and does nothing
 * without it.
 */
export const TOGGLE_LIST_COMMAND: LexicalCommand<ListType> = createCommand(
  'SCRIBO_TOGGLE_LIST_COMMAND'
);

/** The type of the innermost list the selection starts in, or null outside a list. */
export function $getSelectedListType(): ListType | null {
  const block = $getSelectedBlock();
  const selection = $getSelection();
  if (!$isListNode(block) || !$isRangeSelection(selection)) {
    return null;
  }
  const nearest = $getNearestNodeOfType<ListNode>(selection.anchor.getNode(), ListNode);
  return (nearest ?? block).getListType();
}

export const BULLET_LIST_ITEM = toolbarItem({
  id: 'bullet',
  group: 'block',
  order: 20,
  label: 'Bullet List',
  icon: 'bullet-list',
  command: TOGGLE_LIST_COMMAND,
  payload: 'bullet',
  $isActive: () => $getSelectedListType() === 'bullet',
});

export const NUMBERED_LIST_ITEM = toolbarItem({
  id: 'number',
  group: 'block',
  order: 30,
  label: 'Numbered List',
  icon: 'numbered-list',
  command: TOGGLE_LIST_COMMAND,
  payload: 'number',
  $isActive: () => $getSelectedListType() === 'number',
});

const INSERT_LIST_COMMANDS: Record<ListType, LexicalCommand<void>> = {
  bullet: INSERT_UNORDERED_LIST_COMMAND,
  number: INSERT_ORDERED_LIST_COMMAND,
  check: INSERT_CHECK_LIST_COMMAND,
};

/**
 * Bullet and numbered lists: Lexical's list extension, a toggle command, the
 * toolbar items and, with the Markdown extension, the `-` and `1.` syntax.
 */
export const ListsExtension = defineExtension({
  name: LISTS_EXTENSION_NAME,
  dependencies: [BaseExtension, ListExtension],
  peerDependencies: [toolbarItems(BULLET_LIST_ITEM, NUMBERED_LIST_ITEM)],
  register(editor) {
    return editor.registerCommand(
      TOGGLE_LIST_COMMAND,
      (type) => {
        // Without the checklist entry nothing handles the insert, and a
        // checklist that came in as JSON must not be removed either.
        if (
          type === 'check' &&
          !getPeerDependencyFromEditor<AnyLexicalExtension>(editor, CHECKLIST_EXTENSION_NAME)
        ) {
          return false;
        }
        if ($getSelectedListType() === type) {
          return editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
        }
        return editor.dispatchCommand(INSERT_LIST_COMMANDS[type], undefined);
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
