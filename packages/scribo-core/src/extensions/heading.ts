import { $createHeadingNode, $isHeadingNode, type HeadingTagType } from '@lexical/rich-text';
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
import { HEADING_EXTENSION_NAME } from '../names.js';
import { $getSelectedBlock } from '../selection.js';
import { type ToolbarItem, toolbarItem, toolbarItems } from '../toolbar.js';

/** Turns the selected blocks into headings of the given level. */
export const FORMAT_HEADING_COMMAND: LexicalCommand<HeadingTagType> = createCommand(
  'SCRIBO_FORMAT_HEADING_COMMAND'
);

function $isSelectedHeading(tag: HeadingTagType): boolean {
  const block = $getSelectedBlock();
  return $isHeadingNode(block) && block.getTag() === tag;
}

function headingItem(tag: HeadingTagType, level: number): ToolbarItem {
  return toolbarItem({
    id: tag,
    group: 'block',
    order: 10 + level,
    label: `Heading ${level}`,
    icon: tag,
    command: FORMAT_HEADING_COMMAND,
    payload: tag,
    $isActive: () => $isSelectedHeading(tag),
  });
}

/** The toolbar items for heading levels 1 to 4. */
export const HEADING_ITEMS: ToolbarItem[] = [
  headingItem('h1', 1),
  headingItem('h2', 2),
  headingItem('h3', 3),
  headingItem('h4', 4),
];

/**
 * Headings: the command, the toolbar items and, with the Markdown extension,
 * the `#` syntax. The heading node itself comes with Lexical's rich text.
 */
export const HeadingExtension = defineExtension({
  name: HEADING_EXTENSION_NAME,
  dependencies: [BaseExtension],
  peerDependencies: [toolbarItems(...HEADING_ITEMS)],
  register(editor) {
    return editor.registerCommand(
      FORMAT_HEADING_COMMAND,
      (tag) => {
        const selection = $getSelection();
        if ($isRangeSelection(selection) && !$isSelectedHeading(tag)) {
          $setBlocksType(selection, () => $createHeadingNode(tag));
        }
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    );
  },
});
