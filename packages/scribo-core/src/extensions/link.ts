import { $isLinkNode, LinkExtension, TOGGLE_LINK_COMMAND } from '@lexical/link';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  defineExtension,
  type LexicalCommand,
  safeCast,
} from 'lexical';
import { BaseExtension } from '../base.js';
import { LINKS_EXTENSION_NAME } from '../names.js';
import { $getSelectedNode } from '../selection.js';
import { toolbarItem, toolbarItems } from '../toolbar.js';

/**
 * Removes the link at the selection, or, when there is none, links the
 * selection to the extension's `defaultUrl` for a link editor to fill in.
 */
export const TOGGLE_SELECTION_LINK_COMMAND: LexicalCommand<void> = createCommand(
  'SCRIBO_TOGGLE_SELECTION_LINK_COMMAND'
);

/** Whether the selection is in a link. */
export function $isSelectionInLink(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) {
    return false;
  }
  const node = $getSelectedNode(selection);
  return $isLinkNode(node.getParent()) || $isLinkNode(node);
}

export const LINK_ITEM = toolbarItem({
  id: 'link',
  group: 'format',
  order: 100,
  label: 'Insert link',
  icon: 'link',
  command: TOGGLE_SELECTION_LINK_COMMAND,
  $isActive: $isSelectionInLink,
});

export interface LinksConfig {
  /** The URL a new link gets from {@link TOGGLE_SELECTION_LINK_COMMAND}. */
  defaultUrl: string;
}

/**
 * Links: Lexical's link extension, a toggle command for the selection, the
 * toolbar item and, with the Markdown extension, the `[text](url)` syntax.
 * Configure URL validation on Lexical's own `LinkExtension`, and add its
 * `AutoLinkExtension` for links made while typing.
 */
export const LinksExtension = defineExtension({
  name: LINKS_EXTENSION_NAME,
  config: safeCast<LinksConfig>({ defaultUrl: 'https://' }),
  dependencies: [BaseExtension, LinkExtension],
  peerDependencies: [toolbarItems(LINK_ITEM)],
  register(editor, config) {
    return editor.registerCommand(
      TOGGLE_SELECTION_LINK_COMMAND,
      () =>
        editor.dispatchCommand(
          TOGGLE_LINK_COMMAND,
          $isSelectionInLink() ? null : config.defaultUrl
        ),
      COMMAND_PRIORITY_EDITOR
    );
  },
});
