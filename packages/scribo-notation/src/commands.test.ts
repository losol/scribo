// @vitest-environment jsdom
import {
  BaseExtension,
  configExtension,
  getToolbarItems,
  runToolbarItem,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import { MarkdownExtension } from '@eventuras/scribo-core/markdown';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isNodeSelection,
  type ElementNode,
  KEY_ENTER_COMMAND,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $createNotationNode,
  $isNotationNode,
  $selectNode,
  closeNotationSource,
  DEFAULT_NOTATION_SOURCE,
  EDIT_NOTATION_COMMAND,
  getEditingNotation,
  getNotationEditingSignal,
  INSERT_NOTATION_COMMAND,
  NOTATION_ITEM,
  NotationExtension,
  openNotationSource,
  setNotationSource,
} from './index.js';
import { blocks, buildEditor, read, run, update } from './testing/editor.js';

function editor(...more: Parameters<typeof buildEditor>) {
  return buildEditor(BaseExtension, NotationExtension, ToolbarExtension, ...more);
}

/** The key of the first notation block, or null. */
const firstBlock = (current: ReturnType<typeof editor>) =>
  read(current, () => $getRoot().getChildren().find($isNotationNode)?.getKey() ?? null);

const selectedKeys = (current: ReturnType<typeof editor>) =>
  read(current, () => {
    const selection = $getSelection();
    return $isNodeSelection(selection) ? selection.getNodes().map((node) => node.getKey()) : null;
  });

describe('inserting a notation block', () => {
  it('takes the place of an empty paragraph, puts a line after it, selects it and opens it', () => {
    const current = editor();
    update(current, () => $getRoot().clear().append($createParagraphNode()).selectEnd());

    expect(run(current, INSERT_NOTATION_COMMAND, undefined)).toBe(true);
    expect(blocks(current)).toEqual([`notation: ${DEFAULT_NOTATION_SOURCE}`, 'paragraph: ']);
    const key = firstBlock(current);
    expect(selectedKeys(current)).toEqual([key]);
    expect(getEditingNotation(current)).toBe(key);
  });

  it('goes after the block the selection is in, with the source and view given', () => {
    const current = editor();
    update(current, () => {
      $getRoot()
        .clear()
        .append(
          $createParagraphNode().append($createTextNode('First')),
          $createParagraphNode().append($createTextNode('Last'))
        );
      $getRoot().getFirstChildOrThrow<ElementNode>().selectEnd();
    });

    run(current, INSERT_NOTATION_COMMAND, 'q q h');
    run(current, INSERT_NOTATION_COMMAND, { source: 'C4:w', view: 'rhythm' });
    expect(blocks(current)).toEqual([
      'paragraph: First',
      'notation: q q h',
      'notation[rhythm]: C4:w',
      'paragraph: Last',
    ]);
  });

  it('starts with the source the editor is configured with', () => {
    const current = buildEditor(
      BaseExtension,
      configExtension(NotationExtension, { defaultSource: '3/4 | h.' })
    );
    update(current, () => $getRoot().selectEnd());

    run(current, INSERT_NOTATION_COMMAND, undefined);
    expect(blocks(current)[0]).toBe('notation: 3/4 | h.');
  });

  it('contributes a toolbar item to the insert group, which inserts a block', () => {
    const current = editor();
    update(current, () => $getRoot().clear().append($createParagraphNode()).selectEnd());
    const item = getToolbarItems(current).find((candidate) => candidate.id === 'notation');

    expect(item).toBe(NOTATION_ITEM);
    expect(item?.group).toBe('insert');
    let ran = false;
    update(current, () => {
      ran = item ? runToolbarItem(current, item) : false;
    });
    expect(ran).toBe(true);
    expect(blocks(current)[0]).toBe(`notation: ${DEFAULT_NOTATION_SOURCE}`);
  });

  it('is typed as the opening fence and a space, with the Markdown extension', async () => {
    const current = editor(MarkdownExtension);
    const type = (text: string) =>
      update(current, () => {
        const paragraph = $getRoot().getFirstChildOrThrow<ElementNode>();
        paragraph.clear().append($createTextNode(text));
        paragraph.selectEnd();
      });
    update(current, () => $getRoot().clear().append($createParagraphNode()).selectEnd());
    type('```notation');
    // The shortcut runs on the space after the fence, in an update of its own.
    type('```notation ');
    await Promise.resolve();
    update(current, () => {});

    expect(blocks(current)).toEqual([`notation: ${DEFAULT_NOTATION_SOURCE}`, 'paragraph: ']);
    expect(getEditingNotation(current)).toBe(firstBlock(current));
  });
});

describe('opening a block’s source', () => {
  function withBlock() {
    const current = editor();
    update(current, () => {
      const node = $createNotationNode('q q h');
      $getRoot().clear().append($createParagraphNode(), node, $createParagraphNode());
      $selectNode(node);
    });
    return { current, key: firstBlock(current) ?? '' };
  }

  it('opens with Enter on the selected block, ahead of a new paragraph', () => {
    const { current, key } = withBlock();

    expect(run(current, KEY_ENTER_COMMAND, null)).toBe(true);
    expect(getEditingNotation(current)).toBe(key);
    expect(blocks(current)).toEqual(['paragraph: ', 'notation: q q h', 'paragraph: ']);
  });

  it('leaves Enter in the text to the editor', () => {
    const { current } = withBlock();
    update(current, () => $getRoot().getFirstChildOrThrow<ElementNode>().selectEnd());

    run(current, KEY_ENTER_COMMAND, null);
    expect(getEditingNotation(current)).toBeNull();
    expect(blocks(current)).toEqual([
      'paragraph: ',
      'paragraph: ',
      'notation: q q h',
      'paragraph: ',
    ]);
  });

  it('opens by command, for the selected block or a block by its key', () => {
    const { current, key } = withBlock();

    expect(run(current, EDIT_NOTATION_COMMAND, undefined)).toBe(true);
    expect(getEditingNotation(current)).toBe(key);
    closeNotationSource(current);
    expect(getEditingNotation(current)).toBeNull();
    expect(run(current, EDIT_NOTATION_COMMAND, key)).toBe(true);
    expect(run(current, EDIT_NOTATION_COMMAND, 'no-such-key')).toBe(false);
  });

  it('opens nothing in a read-only editor, and closes what was open when it becomes one', () => {
    const { current, key } = withBlock();
    openNotationSource(current, key);

    current.setEditable(false);
    expect(getEditingNotation(current)).toBeNull();
    expect(openNotationSource(current, key)).toBe(false);
    run(current, KEY_ENTER_COMMAND, null);
    expect(getEditingNotation(current)).toBeNull();
  });

  it('closes when the block is removed', () => {
    const { current, key } = withBlock();
    const seen: (string | null)[] = [];
    getNotationEditingSignal(current).subscribe((value) => seen.push(value));
    openNotationSource(current, key);

    update(current, () => $getRoot().getChildren().find($isNotationNode)?.remove());
    expect(getEditingNotation(current)).toBeNull();
    expect(seen).toEqual([null, key, null]);
  });

  it('writes a source and a view as one step, and leaves the stored view when none is given', () => {
    const { current, key } = withBlock();

    expect(setNotationSource(current, key, '3/4 | h.', 'rhythm')).toBe(true);
    expect(setNotationSource(current, key, '3/4 | q q q')).toBe(true);
    expect(blocks(current)[1]).toBe('notation[rhythm]: 3/4 | q q q');
    expect(setNotationSource(current, 'no-such-key', 'w')).toBe(false);
  });

  it('is always closed in an editor without the extension', () => {
    const current = buildEditor(BaseExtension);

    expect(getEditingNotation(current)).toBeNull();
    expect(getNotationEditingSignal(current).peek()).toBeNull();
    expect(openNotationSource(current, 'x')).toBe(false);
  });
});
