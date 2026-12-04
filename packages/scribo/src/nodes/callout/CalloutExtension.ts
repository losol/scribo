import { MARKDOWN_EXTENSION_NAME, toolbarItem, toolbarItems } from '@eventuras/scribo-core';
import type { MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createParagraphNode,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_EDITOR,
  createCommand,
  declarePeerDependency,
  defineExtension,
  type LexicalCommand,
  type LexicalEditor,
  mergeRegister,
  type NodeKey,
} from 'lexical';

import {
  $createCalloutNode,
  $isCalloutNode,
  CALLOUT_TYPES,
  CalloutNode,
  type CalloutType,
} from './CalloutNode';
import { CALLOUT_TRANSFORMER } from './CalloutTransformer';

export const CALLOUT_EXTENSION_NAME = '@eventuras/scribo/Callout';

/** Inserts an empty callout of the given type after the block the selection is in. */
export const INSERT_CALLOUT_COMMAND: LexicalCommand<CalloutType> = createCommand(
  'SCRIBO_INSERT_CALLOUT_COMMAND'
);

/** Changes the type of a callout. */
export const SET_CALLOUT_TYPE_COMMAND: LexicalCommand<{
  nodeKey: NodeKey;
  calloutType: CalloutType;
}> = createCommand('SCRIBO_SET_CALLOUT_TYPE_COMMAND');

/** Removes a callout and leaves its content in its place. */
export const REMOVE_CALLOUT_COMMAND: LexicalCommand<NodeKey> = createCommand(
  'SCRIBO_REMOVE_CALLOUT_COMMAND'
);

export const CALLOUT_ITEM = toolbarItem({
  id: 'callout',
  group: 'insert',
  label: 'Callout',
  icon: 'alert',
  command: INSERT_CALLOUT_COMMAND,
  payload: 'NOTE',
});

function $insertCallout(calloutType: CalloutType): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;

  const anchor = selection.anchor.getNode();
  const topLevel =
    $findMatchingParent(anchor, (n) => n.getParent()?.getType() === 'root') ?? anchor;

  const calloutNode = $createCalloutNode(calloutType);
  const p = $createParagraphNode();
  calloutNode.append(p);
  topLevel.insertAfter(calloutNode);
  p.selectEnd();
}

function $removeCallout(nodeKey: NodeKey): void {
  const node = $getNodeByKey(nodeKey);
  if (!$isCalloutNode(node)) return;

  const children = node.getChildren();
  if (children.length > 0) {
    for (const child of children) {
      node.insertBefore(child);
    }
    node.remove();
  } else {
    const p = $createParagraphNode();
    node.replace(p);
    p.selectEnd();
  }
}

/**
 * The callout's own controls (the type select and the remove button) are plain
 * DOM made by `CalloutNode.createDOM`, and report with bubbling custom events.
 * This turns those events into the commands above.
 */
function registerCalloutEvents(editor: LexicalEditor): () => void {
  const handleTypeChange = (e: Event) => {
    const { nodeKey, calloutType } = (e as CustomEvent).detail;
    if (!nodeKey || !CALLOUT_TYPES.includes(calloutType)) return;
    editor.dispatchCommand(SET_CALLOUT_TYPE_COMMAND, { nodeKey, calloutType });
  };
  const handleRemove = (e: Event) => {
    const { nodeKey } = (e as CustomEvent).detail;
    if (!nodeKey) return;
    editor.dispatchCommand(REMOVE_CALLOUT_COMMAND, nodeKey);
  };

  return editor.registerRootListener((rootElement, prevRootElement) => {
    // The events are caught on the parent, as before, so they are also heard
    // when a callout is the root's only child.
    const prevTarget = prevRootElement?.parentElement;
    prevTarget?.removeEventListener('callout-type-change', handleTypeChange);
    prevTarget?.removeEventListener('callout-remove', handleRemove);
    const target = rootElement?.parentElement;
    target?.addEventListener('callout-type-change', handleTypeChange);
    target?.addEventListener('callout-remove', handleRemove);
  });
}

/**
 * Registers the callout commands and the bridge from the callout's DOM
 * controls to them. `CalloutExtension` calls it; so does the `CalloutPlugin`
 * component in an editor set up without the extension.
 */
export function registerCallout(editor: LexicalEditor): () => void {
  return mergeRegister(
    editor.registerCommand(
      INSERT_CALLOUT_COMMAND,
      (calloutType) => {
        $insertCallout(calloutType);
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    ),
    editor.registerCommand(
      SET_CALLOUT_TYPE_COMMAND,
      ({ nodeKey, calloutType }) => {
        const node = $getNodeByKey(nodeKey);
        if ($isCalloutNode(node)) {
          node.setCalloutType(calloutType);
        }
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    ),
    editor.registerCommand(
      REMOVE_CALLOUT_COMMAND,
      (nodeKey) => {
        $removeCallout(nodeKey);
        return true;
      },
      COMMAND_PRIORITY_EDITOR
    ),
    registerCalloutEvents(editor)
  );
}

/**
 * Callouts (`> [!NOTE]`) as a Lexical extension: the node, the commands, the
 * Markdown transformer and the toolbar item.
 */
export const CalloutExtension = defineExtension({
  name: CALLOUT_EXTENSION_NAME,
  nodes: [CalloutNode],
  peerDependencies: [
    declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
      transformers: [CALLOUT_TRANSFORMER],
    }),
    toolbarItems(CALLOUT_ITEM),
  ],
  register: registerCallout,
});
