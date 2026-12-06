import { $getExtensionOutput } from '@lexical/extension';
import { HistoryExtension } from '@lexical/history';
import { RichTextExtension } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  defineExtension,
  FORMAT_TEXT_COMMAND,
  type LexicalCommand,
  REDO_COMMAND,
  UNDO_COMMAND,
} from 'lexical';
import { BASE_EXTENSION_NAME } from './names.js';
import { $getSelectedBlock, $selectionHasFormat } from './selection.js';
import { toolbarItem, toolbarItems } from './toolbar.js';

/** Turns the selected blocks into paragraphs. */
export const FORMAT_PARAGRAPH_COMMAND: LexicalCommand<void> = createCommand(
  'SCRIBO_FORMAT_PARAGRAPH_COMMAND'
);

export const UNDO_ITEM = toolbarItem({
  id: 'undo',
  group: 'history',
  order: 0,
  label: 'Undo',
  icon: 'undo',
  command: UNDO_COMMAND,
  $isEnabled: () => $getExtensionOutput(HistoryExtension).canUndo.peek(),
});

export const REDO_ITEM = toolbarItem({
  id: 'redo',
  group: 'history',
  order: 10,
  label: 'Redo',
  icon: 'redo',
  command: REDO_COMMAND,
  $isEnabled: () => $getExtensionOutput(HistoryExtension).canRedo.peek(),
});

export const PARAGRAPH_ITEM = toolbarItem({
  id: 'paragraph',
  group: 'block',
  order: 0,
  label: 'Normal',
  icon: 'paragraph',
  command: FORMAT_PARAGRAPH_COMMAND,
  $isActive: () => $getSelectedBlock()?.getType() === 'paragraph',
});

export const BOLD_ITEM = toolbarItem({
  id: 'bold',
  group: 'format',
  order: 0,
  label: 'Bold',
  icon: 'bold',
  command: FORMAT_TEXT_COMMAND,
  payload: 'bold',
  $isActive: () => $selectionHasFormat('bold'),
});

export const ITALIC_ITEM = toolbarItem({
  id: 'italic',
  group: 'format',
  order: 10,
  label: 'Italic',
  icon: 'italic',
  command: FORMAT_TEXT_COMMAND,
  payload: 'italic',
  $isActive: () => $selectionHasFormat('italic'),
});

export const STRIKETHROUGH_ITEM = toolbarItem({
  id: 'strikethrough',
  group: 'format',
  order: 20,
  label: 'Strikethrough',
  icon: 'strikethrough',
  command: FORMAT_TEXT_COMMAND,
  payload: 'strikethrough',
  $isActive: () => $selectionHasFormat('strikethrough'),
});

export const INLINE_CODE_ITEM = toolbarItem({
  id: 'inline-code',
  group: 'format',
  order: 30,
  label: 'Code',
  icon: 'inline-code',
  command: FORMAT_TEXT_COMMAND,
  payload: 'code',
  $isActive: () => $selectionHasFormat('code'),
});

/**
 * The smallest editor: paragraphs, the text formats (bold, italic,
 * strikethrough, inline code) and undo. Everything else is opt-in, from
 * `@eventuras/scribo-core/extensions/*` or from other packages.
 */
export const BaseExtension = defineExtension({
  name: BASE_EXTENSION_NAME,
  dependencies: [RichTextExtension, HistoryExtension],
  peerDependencies: [
    toolbarItems(
      UNDO_ITEM,
      REDO_ITEM,
      PARAGRAPH_ITEM,
      BOLD_ITEM,
      ITALIC_ITEM,
      STRIKETHROUGH_ITEM,
      INLINE_CODE_ITEM
    ),
  ],
  register(editor) {
    return editor.registerCommand(
      FORMAT_PARAGRAPH_COMMAND,
      () => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          $setBlocksType(selection, () => $createParagraphNode());
        }
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
