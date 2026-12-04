import { MARKDOWN_EXTENSION_NAME, toolbarItem, toolbarItems } from '@eventuras/scribo-core';
import type { MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { $findMatchingParent } from '@lexical/utils';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  declarePeerDependency,
  defineExtension,
  type LexicalCommand,
} from 'lexical';

import {
  $createScheduleItemNode,
  type ScheduleItemData,
  ScheduleItemNode,
} from './ScheduleItemNode';
import { SCHEDULE_ITEM_TRANSFORMER } from './ScheduleTransformer';

export const SCHEDULE_EXTENSION_NAME = '@eventuras/scribo/Schedule';

/**
 * Inserts a schedule item after the block the selection is in, empty unless
 * the payload gives its fields.
 */
export const INSERT_SCHEDULE_ITEM_COMMAND: LexicalCommand<ScheduleItemData | undefined> =
  createCommand('SCRIBO_INSERT_SCHEDULE_ITEM_COMMAND');

export const SCHEDULE_ITEM = toolbarItem({
  id: 'schedule-item',
  group: 'insert',
  label: 'Schedule Item',
  icon: 'schedule',
  command: INSERT_SCHEDULE_ITEM_COMMAND,
});

function $insertScheduleItem(data: ScheduleItemData): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;

  const anchor = selection.anchor.getNode();
  const topLevel =
    $findMatchingParent(anchor, (n) => n.getParent()?.getType() === 'root') ?? anchor;

  const node = $createScheduleItemNode(data);
  topLevel.insertAfter(node);
  node.selectEnd();
}

/**
 * Schedule items in eventuras' format (`- **09:00** Title | Speaker`) as a
 * Lexical extension: the node, the insert command, the Markdown transformer
 * and the toolbar item.
 */
export const ScheduleExtension = defineExtension({
  name: SCHEDULE_EXTENSION_NAME,
  nodes: [ScheduleItemNode],
  peerDependencies: [
    declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
      transformers: [SCHEDULE_ITEM_TRANSFORMER],
    }),
    toolbarItems(SCHEDULE_ITEM),
  ],
  register(editor) {
    return editor.registerCommand(
      INSERT_SCHEDULE_ITEM_COMMAND,
      (data) => {
        $insertScheduleItem(data ?? { time: '', title: '' });
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
