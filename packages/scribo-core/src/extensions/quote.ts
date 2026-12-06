import { $createQuoteNode, $isQuoteNode } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  defineExtension,
  type LexicalCommand,
} from 'lexical';
import { BaseExtension } from '../base.js';
import { QUOTE_EXTENSION_NAME } from '../names.js';
import { $getSelectedBlock } from '../selection.js';
import { toolbarItem, toolbarItems } from '../toolbar.js';

/** Turns the selected blocks into quotes. */
export const FORMAT_QUOTE_COMMAND: LexicalCommand<void> = createCommand(
  'SCRIBO_FORMAT_QUOTE_COMMAND'
);

export const QUOTE_ITEM = toolbarItem({
  id: 'quote',
  group: 'block',
  order: 40,
  label: 'Quote',
  icon: 'quote',
  command: FORMAT_QUOTE_COMMAND,
  $isActive: () => $isQuoteNode($getSelectedBlock()),
});

/**
 * Quotes: the command, the toolbar item and, with the Markdown extension, the
 * `>` syntax. The quote node itself comes with Lexical's rich text.
 */
export const QuoteExtension = defineExtension({
  name: QUOTE_EXTENSION_NAME,
  dependencies: [BaseExtension],
  peerDependencies: [toolbarItems(QUOTE_ITEM)],
  register(editor) {
    return editor.registerCommand(
      FORMAT_QUOTE_COMMAND,
      () => {
        const selection = $getSelection();
        if ($isRangeSelection(selection) && !$isQuoteNode($getSelectedBlock())) {
          $setBlocksType(selection, () => $createQuoteNode());
        }
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
