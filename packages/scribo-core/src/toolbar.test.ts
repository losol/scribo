// @vitest-environment jsdom
import { createCommand } from 'lexical';
import { describe, expect, it } from 'vitest';
import { CodeBlocksExtension } from './extensions/code.js';
import { HeadingExtension } from './extensions/heading.js';
import { LinksExtension } from './extensions/link.js';
import { ListsExtension } from './extensions/list.js';
import { QuoteExtension } from './extensions/quote.js';
import {
  BaseExtension,
  configExtension,
  defineExtension,
  getToolbarItems,
  readToolbarState,
  runToolbarItem,
  ToolbarExtension,
  type ToolbarItem,
  toolbarItem,
  toolbarItems,
} from './index.js';
import { exportMarkdown, MarkdownExtension } from './markdown/index.js';
import { blockTypes, buildEditor, setText } from './testing/editor.js';

const ALL = [
  BaseExtension,
  HeadingExtension,
  QuoteExtension,
  ListsExtension,
  LinksExtension,
  CodeBlocksExtension,
  ToolbarExtension,
  MarkdownExtension,
];

function ids(items: readonly ToolbarItem[]): string[] {
  return items.map((item) => item.id);
}

function item(editor: Parameters<typeof getToolbarItems>[0], id: string): ToolbarItem {
  const found = getToolbarItems(editor).find((candidate) => candidate.id === id);
  if (!found) throw new Error(`No toolbar item "${id}"`);
  return found;
}

/** Runs an item and commits the update at once, as a click in a mounted editor does. */
function run(editor: Parameters<typeof getToolbarItems>[0], id: string) {
  editor.update(() => runToolbarItem(editor, item(editor, id)), { discrete: true });
}

function state(editor: Parameters<typeof getToolbarItems>[0], id: string) {
  const found = readToolbarState(editor).find((candidate) => candidate.item.id === id);
  if (!found) throw new Error(`No toolbar item "${id}"`);
  return { active: found.active, enabled: found.enabled };
}

describe('the toolbar extension', () => {
  it('has the items of the base alone', () => {
    const editor = buildEditor(BaseExtension, ToolbarExtension);

    expect(ids(getToolbarItems(editor))).toEqual([
      'undo',
      'redo',
      'paragraph',
      'bold',
      'italic',
      'strikethrough',
      'inline-code',
    ]);
  });

  it('sorts the items of every entry by group and order, whatever order they load in', () => {
    const expected = [
      'undo',
      'redo',
      'paragraph',
      'h1',
      'h2',
      'h3',
      'h4',
      'bullet',
      'number',
      'quote',
      'code',
      'bold',
      'italic',
      'strikethrough',
      'inline-code',
      'link',
    ];

    expect(ids(getToolbarItems(buildEditor(...ALL)))).toEqual(expected);
    expect(ids(getToolbarItems(buildEditor(...[...ALL].reverse())))).toEqual(expected);
  });

  it('holds only data: every item names a command and has no reference to the editor', () => {
    for (const toolbar of getToolbarItems(buildEditor(...ALL))) {
      expect(toolbar.command).toHaveProperty('type');
      expect(toolbar.label).toBeTypeOf('string');
      expect(toolbar.group).toBeTypeOf('string');
    }
  });

  it('leaves out hidden items, replaces an item with the same id, and takes a group order', () => {
    const COMMAND = createCommand<void>('TEST');
    const Extra = defineExtension({
      name: 'test/Extra',
      peerDependencies: [
        toolbarItems(
          toolbarItem({ id: 'extra', group: 'extra', label: 'Extra', command: COMMAND }),
          toolbarItem({ id: 'bold', group: 'format', label: 'Fet', command: COMMAND })
        ),
      ],
    });
    const editor = buildEditor(
      BaseExtension,
      Extra,
      configExtension(ToolbarExtension, {
        hidden: ['strikethrough', 'inline-code', 'paragraph'],
        groups: ['extra', 'format'],
      })
    );

    expect(ids(getToolbarItems(editor))).toEqual(['extra', 'bold', 'italic', 'undo', 'redo']);
    expect(item(editor, 'bold').label).toBe('Fet');
  });

  it('reports which items are active for the selection', () => {
    const editor = buildEditor(...ALL);
    setText(editor, 'hello');

    expect(state(editor, 'paragraph').active).toBe(true);
    expect(state(editor, 'bold').active).toBe(false);

    run(editor, 'bold');
    run(editor, 'h2');

    expect(state(editor, 'bold').active).toBe(true);
    expect(state(editor, 'h2').active).toBe(true);
    expect(state(editor, 'h1').active).toBe(false);
    expect(state(editor, 'paragraph').active).toBe(false);
    expect(exportMarkdown(editor)).toBe('## **hello**');
  });

  it.each([
    ['h1', 'heading', '# hello'],
    ['quote', 'quote', '> hello'],
    ['code', 'code', '```\nhello\n```'],
    ['bullet', 'list', '- hello'],
    ['number', 'list', '1. hello'],
  ])('runs %s through its command, and "paragraph" back', (id, type, markdown) => {
    const editor = buildEditor(...ALL);
    setText(editor, 'hello');

    run(editor, id);
    expect(blockTypes(editor)).toEqual([type]);
    expect(state(editor, id).active).toBe(true);
    expect(exportMarkdown(editor)).toBe(markdown);

    if (type === 'list') {
      // Running the active list type again removes the list.
      run(editor, id);
    } else {
      run(editor, 'paragraph');
    }
    expect(blockTypes(editor)).toEqual(['paragraph']);
  });

  it('toggles a link on the selection', () => {
    const editor = buildEditor(...ALL);
    setText(editor, 'hello');

    run(editor, 'link');
    expect(exportMarkdown(editor)).toBe('[hello](https://)');
    expect(state(editor, 'link').active).toBe(true);

    run(editor, 'link');
    expect(exportMarkdown(editor)).toBe('hello');
  });

  it('enables undo and redo from the history', () => {
    const editor = buildEditor(...ALL);
    editor.setRootElement(document.createElement('div'));
    expect(state(editor, 'undo').enabled).toBe(false);

    setText(editor, 'hello');
    run(editor, 'h1');
    expect(state(editor, 'undo').enabled).toBe(true);
    expect(state(editor, 'redo').enabled).toBe(false);

    run(editor, 'undo');
    expect(state(editor, 'redo').enabled).toBe(true);
    expect(exportMarkdown(editor)).toBe('hello');
  });

  it('does not run an item while the editor is read-only', () => {
    const editor = buildEditor(...ALL);
    setText(editor, 'hello');
    editor.setEditable(false);

    run(editor, 'h1');
    expect(exportMarkdown(editor)).toBe('hello');
  });

  it('does not run an item that is not enabled', () => {
    let ran = 0;
    const NEVER = createCommand<void>('NEVER');
    const Never = defineExtension({
      name: '[test] never',
      peerDependencies: [
        toolbarItems(
          toolbarItem({
            id: 'never',
            group: 'insert',
            label: 'Never',
            command: NEVER,
            $isEnabled: () => false,
          })
        ),
      ],
      register: (editor) =>
        editor.registerCommand(
          NEVER,
          () => {
            ran++;
            return true;
          },
          0
        ),
    });
    const editor = buildEditor(BaseExtension, Never, ToolbarExtension);

    run(editor, 'never');
    expect(ran).toBe(0);
  });

  it('disables every item while the editor is read-only', () => {
    const editor = buildEditor(...ALL);
    setText(editor, 'hello');
    editor.setEditable(false);

    expect(readToolbarState(editor).every((entry) => !entry.enabled)).toBe(true);
  });
});
