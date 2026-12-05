import { $isListItemNode, $isListNode } from '@lexical/list';
import {
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  COLLABORATION_TAG,
  HISTORIC_TAG,
  type LexicalEditor,
} from 'lexical';

/** `[ ] `, `[] ` or `[x] ` at the start of a list item. */
const TYPED_MARKER = /^\[( |x)?\] $/i;

/**
 * Typing `- ` makes a bullet list at once, so the rest of `- [ ] ` is typed
 * inside a list item, where Lexical's Markdown shortcuts do not look. This
 * turns the list into a checklist when the marker is completed there, by
 * typing its closing space, outside inline code. `[ ] `
 * at the start of a paragraph is Lexical's own shortcut.
 */
export function registerTypedChecklistMarker(editor: LexicalEditor): () => void {
  return editor.registerUpdateListener(({ tags, dirtyLeaves, editorState, prevEditorState }) => {
    if (tags.has(HISTORIC_TAG) || tags.has(COLLABORATION_TAG) || editor.isComposing()) {
      return;
    }
    const selection = editorState.read($getSelection);
    const previous = prevEditorState.read($getSelection);
    if (
      !$isRangeSelection(selection) ||
      !selection.isCollapsed() ||
      !$isRangeSelection(previous) ||
      !previous.isCollapsed() ||
      !dirtyLeaves.has(selection.anchor.key)
    ) {
      return;
    }
    const { key, offset } = selection.anchor;
    // A dirty leaf is not a keystroke: it is also what a paste or a change of
    // style leaves. Only the closing space, typed at the caret, counts.
    const typedSpace = editorState.read(() => {
      const node = $getNodeByKey(key);
      const before = prevEditorState._nodeMap.get(key);
      if (!$isTextNode(node) || !$isTextNode(before) || previous.anchor.key !== key) {
        return false;
      }
      const text = node.__text;
      return (
        previous.anchor.offset === offset - 1 &&
        text[offset - 1] === ' ' &&
        before.__text === text.slice(0, offset - 1) + text.slice(offset)
      );
    });
    if (!typedSpace) {
      return;
    }
    editor.update(() => {
      const text = $getNodeByKey(key);
      const item = text?.getParent();
      const list = item?.getParent();
      if (
        !$isTextNode(text) ||
        text.hasFormat('code') ||
        !$isListItemNode(item) ||
        !$isListNode(list) ||
        list.getListType() !== 'bullet' ||
        item.getFirstChild() !== text
      ) {
        return;
      }
      const marker = text.getTextContent().slice(0, offset).match(TYPED_MARKER);
      if (!marker) {
        return;
      }
      list.setListType('check');
      item.setChecked(marker[1]?.toLowerCase() === 'x');
      text.spliceText(0, offset, '', true);
      if (text.getTextContentSize() === 0) {
        text.remove();
        item.selectStart();
      }
    });
  });
}
