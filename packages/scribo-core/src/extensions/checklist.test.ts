// @vitest-environment jsdom
import {
  $createListItemNode,
  $createListNode,
  $isListItemNode,
  $isListNode,
  type ListItemNode,
} from '@lexical/list';
import {
  $createRangeSelection,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $setSelection,
  type LexicalCommand,
  REDO_COMMAND,
  UNDO_COMMAND,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  BaseExtension,
  configExtension,
  exportJSON,
  getChecklistItems,
  getToolbarItems,
  importJSON,
  readToolbarState,
  runToolbarItem,
  ToolbarExtension,
  toggleChecklistItem,
} from '../index.js';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '../markdown/index.js';
import { blockTypes, buildEditor, setText } from '../testing/editor.js';
import {
  $getSelectedChecklistItem,
  CHECKLIST_ITEM,
  ChecklistExtension,
  TOGGLE_CHECKLIST_ITEM_COMMAND,
} from './checklist.js';
import { ListsExtension, TOGGLE_LIST_COMMAND } from './list.js';

type Editor = ReturnType<typeof buildEditor>;

/** The list type and the items' checked states of the first block. */
function firstList(editor: Editor): { type: string; checked: Array<boolean | undefined> } {
  return editor.getEditorState().read(() => {
    const list = $getRoot().getFirstChildOrThrow();
    if (!$isListNode(list)) throw new Error('not a list');
    return {
      type: list.getListType(),
      checked: list.getChildren<ListItemNode>().map((item) => item.getChecked()),
    };
  });
}

/**
 * The Markdown an editor exports, read into a new editor with lists and no
 * checklists: the first block's list type and the text of its first item.
 *
 * Text that would read back as syntax has to be escaped, and how is Lexical's
 * to decide: 0.53 and later escape a checklist marker that is text (`- [ &#93;
 * milk`), earlier versions wrote it as typed. Whatever the version the app
 * has, the text must come back as text.
 */
function readBack(editor: Editor): { type: string; text: string } {
  const reader = buildEditor(BaseExtension, ListsExtension, MarkdownExtension);
  importMarkdown(reader, exportMarkdown(editor));
  return reader.getEditorState().read(() => {
    const list = $getRoot().getFirstChildOrThrow();
    if (!$isListNode(list)) throw new Error('not a list');
    return { type: list.getListType(), text: list.getFirstChildOrThrow().getTextContent() };
  });
}

function itemKeys(editor: Editor): string[] {
  return editor.getEditorState().read(() => {
    const list = $getRoot().getFirstChildOrThrow();
    return $isListNode(list) ? list.getChildrenKeys() : [];
  });
}

function dispatch<Payload>(editor: Editor, command: LexicalCommand<Payload>, payload: Payload) {
  let handled = false;
  editor.update(
    () => {
      handled = editor.dispatchCommand(command, payload);
    },
    { discrete: true }
  );
  return handled;
}

function isActive(editor: Editor, id: string): boolean | undefined {
  return readToolbarState(editor).find((state) => state.item.id === id)?.active;
}

describe('the checklist entry', () => {
  it('contributes its toolbar item after the other lists', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, ToolbarExtension);
    const block = getToolbarItems(editor)
      .filter((item) => item.group === 'block')
      .map((item) => item.id);

    expect(block).toEqual(['paragraph', 'bullet', 'number', 'check']);
  });

  it('toggles a checklist from the toolbar', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, ToolbarExtension);
    setText(editor, 'Buy milk');

    editor.update(() => runToolbarItem(editor, CHECKLIST_ITEM), { discrete: true });
    expect(firstList(editor)).toEqual({ type: 'check', checked: [false] });
    expect(isActive(editor, 'check')).toBe(true);
    expect(isActive(editor, 'bullet')).toBe(false);

    editor.update(() => runToolbarItem(editor, CHECKLIST_ITEM), { discrete: true });
    expect(blockTypes(editor)).toEqual(['paragraph']);
    expect(isActive(editor, 'check')).toBe(false);
  });

  it('turns a bullet list into a checklist and back', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension);
    setText(editor, 'Buy milk');

    dispatch(editor, TOGGLE_LIST_COMMAND, 'bullet');
    dispatch(editor, TOGGLE_LIST_COMMAND, 'check');
    expect(firstList(editor).type).toBe('check');

    dispatch(editor, TOGGLE_LIST_COMMAND, 'bullet');
    expect(firstList(editor).type).toBe('bullet');
  });

  it('leaves the check type alone without the checklist entry', () => {
    const editor = buildEditor(BaseExtension, ListsExtension);
    setText(editor, 'Buy milk');

    expect(dispatch(editor, TOGGLE_LIST_COMMAND, 'check')).toBe(false);
    expect(blockTypes(editor)).toEqual(['paragraph']);
  });

  it('leaves an imported checklist alone without the checklist entry', () => {
    const source = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(source, '- [x] milk');
    const editor = buildEditor(BaseExtension, ListsExtension);
    importJSON(editor, exportJSON(source));
    editor.update(() => $getRoot().selectEnd(), { discrete: true });

    expect(dispatch(editor, TOGGLE_LIST_COMMAND, 'check')).toBe(false);
    expect(firstList(editor)).toEqual({ type: 'check', checked: [true] });
  });

  it('ticks the selected item, and an item by key', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- [ ] milk\n- [ ] bread');
    editor.update(() => $getRoot().selectEnd(), { discrete: true });

    expect(editor.getEditorState().read(() => $getSelectedChecklistItem()?.getTextContent())).toBe(
      'bread'
    );
    expect(dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, undefined)).toBe(true);
    expect(firstList(editor).checked).toEqual([false, true]);

    const [milk] = itemKeys(editor);
    dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, milk);
    dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, undefined);
    expect(firstList(editor).checked).toEqual([true, false]);
  });

  it('ticks an item in a read-only editor', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- [ ] milk');
    editor.setEditable(false);

    const [milk] = itemKeys(editor);
    dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, milk);

    expect(firstList(editor).checked).toEqual([true]);
  });

  it('does not tick what is not a checklist item', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- milk\n\nA paragraph');
    const [bullet] = itemKeys(editor);
    editor.update(() => $getRoot().selectEnd(), { discrete: true });

    expect(dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, undefined)).toBe(false);
    expect(dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, bullet)).toBe(false);
    expect(dispatch(editor, TOGGLE_CHECKLIST_ITEM_COMMAND, 'no-such-key')).toBe(false);
    expect(firstList(editor)).toEqual({ type: 'bullet', checked: [undefined] });
  });

  it('keeps the ticks through JSON', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- [x] milk\n- [ ] bread');

    const other = buildEditor(BaseExtension, ChecklistExtension);
    importJSON(other, exportJSON(editor));

    expect(firstList(other)).toEqual({ type: 'check', checked: [true, false] });
  });

  it('agrees with toggleChecklistItem on the JSON', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- [ ] milk\n    - [ ] oat\n- [ ] bread');
    const json = exportJSON(editor);
    expect(getChecklistItems(json).map((item) => item.text)).toEqual(['milk', 'oat', 'bread']);

    importJSON(editor, toggleChecklistItem(json, 1));

    expect(exportMarkdown(editor)).toBe('- [ ] milk\n    - [x] oat\n- [ ] bread');
  });
});

describe('checklists in Markdown', () => {
  const DOCUMENT = '- [ ] milk\n- [x] bread\n    - [ ] rye\n\n- a bullet\n\n1. a number';

  it('round-trips checklists beside the other lists', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, DOCUMENT);

    expect(blockTypes(editor)).toEqual(['list', 'list', 'list']);
    expect(firstList(editor).type).toBe('check');
    expect(exportMarkdown(editor)).toBe(DOCUMENT);
  });

  it('reads an upper-case X as ticked', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    importMarkdown(editor, '- [X] milk');

    expect(firstList(editor)).toEqual({ type: 'check', checked: [true] });
    expect(exportMarkdown(editor)).toBe('- [x] milk');
  });

  it('reads the syntax as a bullet without the checklist entry', () => {
    const editor = buildEditor(BaseExtension, ListsExtension, MarkdownExtension);
    importMarkdown(editor, '- [ ] milk');

    expect(firstList(editor).type).toBe('bullet');
    expect(readBack(editor)).toEqual({ type: 'bullet', text: '[ ] milk' });
  });

  function startTyping(editor: Editor) {
    editor.setRootElement(document.createElement('div'));
    setText(editor, '');
    editor.update(
      () => {
        const paragraph = $getRoot().getFirstChildOrThrow();
        const selection = $createRangeSelection();
        selection.anchor.set(paragraph.getKey(), 0, 'element');
        selection.focus.set(paragraph.getKey(), 0, 'element');
        $setSelection(selection);
      },
      { discrete: true }
    );
  }

  function type(editor: Editor, text: string) {
    for (const character of text) {
      editor.update(
        () => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) selection.insertText(character);
        },
        { discrete: true }
      );
    }
  }

  it.each([
    ['- [ ] milk', false],
    ['- [x] milk', true],
    ['- [] milk', false],
    ['[ ] milk', false],
    ['[x] milk', true],
  ])('turns typed %s into a checklist item', (typed, checked) => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    startTyping(editor);
    type(editor, typed);

    expect(firstList(editor)).toEqual({ type: 'check', checked: [checked] });
    expect(exportMarkdown(editor)).toBe(`- [${checked ? 'x' : ' '}] milk`);
  });

  it('keeps the caret in the item when the marker is typed', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    startTyping(editor);
    type(editor, '- [ ] ');
    // The shortcut answers the update that typed the space with one of its own.
    await Promise.resolve();

    const inItem = editor.getEditorState().read(() => {
      const selection = $getSelection();
      return $isRangeSelection(selection) && $isListItemNode(selection.anchor.getNode());
    });
    expect(inItem).toBe(true);
    expect(firstList(editor)).toEqual({ type: 'check', checked: [false] });
  });

  it('leaves brackets alone further into a bullet item', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    startTyping(editor);
    type(editor, '- see [x] here');

    expect(firstList(editor).type).toBe('bullet');
    expect(readBack(editor)).toEqual({ type: 'bullet', text: 'see [x] here' });
  });

  /** A bullet list of one item with the text, and the caret at the offset. */
  function bulletItem(editor: Editor, text: string, offset: number, format?: 'code') {
    editor.setRootElement(document.createElement('div'));
    editor.update(
      () => {
        const item = $createListItemNode();
        $getRoot().clear().append($createListNode('bullet').append(item));
        if (text === '') {
          item.select();
          return;
        }
        const node = $createTextNode(text);
        if (format) node.toggleFormat(format);
        item.append(node);
        // As in a real editor, the caret carries the format it sits in.
        node.select(offset, offset).setFormat(node.getFormat());
      },
      { discrete: true }
    );
  }

  it('keeps a pasted marker as text', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    bulletItem(editor, '', 0);
    editor.update(
      () => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) selection.insertText('[ ] ');
      },
      { discrete: true }
    );
    await Promise.resolve();

    expect(firstList(editor).type).toBe('bullet');
    expect(readBack(editor).type).toBe('bullet');
    expect(readBack(editor).text.trimEnd()).toBe('[ ]');
  });

  it('keeps the marker when only the style of its text changes', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    bulletItem(editor, '[ ] milk', 4);
    editor.update(
      () => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) selection.anchor.getNode().markDirty();
      },
      { discrete: true }
    );
    await Promise.resolve();

    expect(firstList(editor).type).toBe('bullet');
    expect(readBack(editor)).toEqual({ type: 'bullet', text: '[ ] milk' });
  });

  it('keeps a marker whose space is typed further in', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    bulletItem(editor, '[ ] milk', 8);
    type(editor, ' ');
    await Promise.resolve();

    expect(firstList(editor).type).toBe('bullet');
  });

  it('leaves a marker in inline code alone', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    bulletItem(editor, '[ ]', 3, 'code');
    type(editor, ' ');
    await Promise.resolve();

    expect(firstList(editor).type).toBe('bullet');
    expect(exportMarkdown(editor)).toBe('- `[ ] `');
  });

  it('can undo the typed marker', async () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension, MarkdownExtension);
    startTyping(editor);
    type(editor, '- [ ] ');
    await Promise.resolve();
    expect(firstList(editor).type).toBe('check');

    dispatch(editor, UNDO_COMMAND, undefined);
    expect(firstList(editor).type).toBe('bullet');

    dispatch(editor, REDO_COMMAND, undefined);
    expect(firstList(editor).type).toBe('check');
  });

  it('leaves the typed marker alone with shortcuts off', () => {
    const editor = buildEditor(
      BaseExtension,
      ChecklistExtension,
      configExtension(MarkdownExtension, { shortcuts: false })
    );
    startTyping(editor);
    type(editor, '- [ ] milk');

    expect(blockTypes(editor)).toEqual(['paragraph']);
  });

  it('leaves the typed marker in a bullet list alone without Markdown', () => {
    const editor = buildEditor(BaseExtension, ChecklistExtension);
    startTyping(editor);
    dispatch(editor, TOGGLE_LIST_COMMAND, 'bullet');
    type(editor, '[ ] milk');

    expect(firstList(editor).type).toBe('bullet');
  });
});
