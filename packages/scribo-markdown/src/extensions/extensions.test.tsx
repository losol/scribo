// @vitest-environment jsdom
import {
  BaseExtension,
  buildEditorFromExtensions,
  defineExtension,
  getPeerDependencyFromEditor,
  getToolbarItems,
  runToolbarItem,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import {
  exportMarkdown,
  getMarkdownTransformers,
  importMarkdown,
  MarkdownExtension,
} from '@eventuras/scribo-core/markdown';
import { type ElementTransformer, TRANSFORMERS } from '@lexical/markdown';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type AnyLexicalExtension,
  type LexicalEditor,
  ParagraphNode,
  type SerializedParagraphNode,
} from 'lexical';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MarkdownEditor from '../MarkdownEditor.js';
import {
  CALLOUT_TRANSFORMER,
  calloutPlugin,
  INSERT_CALLOUT_COMMAND,
} from '../nodes/callout/index.js';
import {
  INSERT_SCHEDULE_ITEM_COMMAND,
  SCHEDULE_ITEM_TRANSFORMER,
  schedulePlugin,
} from '../nodes/schedule/index.js';
import { createEditorCapture, outline, renderEditor, select } from '../testing/renderEditor.js';
import type { ScriboPlugin } from '../types.js';
import { createMarkdownEditorExtension } from './markdownEditorExtension.js';
import { scriboPluginExtension } from './scriboPluginExtension.js';

afterEach(cleanup);

/** A third-party plugin in the 0.10 shape: a node, a transformer and a button with a closure. */
class NoteNode extends ParagraphNode {
  static getType(): string {
    return 'note';
  }
  static clone(node: NoteNode): NoteNode {
    return new NoteNode(node.__key);
  }
  static importJSON(): NoteNode {
    return new NoteNode();
  }
  exportJSON(): SerializedParagraphNode {
    return { ...super.exportJSON(), type: 'note' };
  }
}

const NOTE_TRANSFORMER: ElementTransformer = {
  type: 'element',
  dependencies: [NoteNode],
  regExp: /^!!\s/,
  export: (node, exportChildren) =>
    node instanceof NoteNode ? `!! ${exportChildren(node)}` : null,
  replace: (parentNode, children) => {
    const note = new NoteNode();
    note.append(...children);
    parentNode.replace(note);
  },
};

function notePlugin(onSelect = vi.fn()): ScriboPlugin {
  return {
    name: 'note',
    nodes: [NoteNode],
    transformers: [NOTE_TRANSFORMER],
    toolbarButtons: [
      { key: 'note', label: 'Note', iconClass: 'note-icon', onSelect },
      { key: 'note-two', label: 'Second note', onSelect },
    ],
  };
}

function build(...dependencies: AnyLexicalExtension[]) {
  return buildEditorFromExtensions(
    defineExtension({
      name: '[test]',
      dependencies: [...dependencies, ToolbarExtension, MarkdownExtension],
    })
  );
}

function insertIds(editor: LexicalEditor): string[] {
  return getToolbarItems(editor)
    .filter((item) => item.group === 'insert')
    .map((item) => item.id);
}

describe('the ScriboPlugin adapter', () => {
  it('registers the nodes and contributes the transformers before the stock ones', () => {
    const editor = build(scriboPluginExtension(notePlugin()));

    expect(editor.hasNodes([NoteNode])).toBe(true);
    expect(getMarkdownTransformers(editor)[0]).toBe(NOTE_TRANSFORMER);

    importMarkdown(editor, '!! remember\n\ntext');
    expect(outline(editor)).toEqual(['note', '  text "remember"', 'paragraph', '  text "text"']);
    expect(exportMarkdown(editor)).toBe('!! remember\n\ntext');
  });

  it('turns each toolbar button into an item whose command calls onSelect with the editor', () => {
    const onSelect = vi.fn();
    const editor = build(scriboPluginExtension(notePlugin(onSelect)));
    const [first, second] = getToolbarItems(editor).filter((item) => item.group === 'insert');

    expect(first).toMatchObject({
      id: '@eventuras/scribo-markdown/plugin/0/note/note',
      label: 'Note',
      icon: 'note-icon',
    });
    expect(second).toMatchObject({
      id: '@eventuras/scribo-markdown/plugin/0/note/note-two',
      label: 'Second note',
      icon: undefined,
    });
    expect(first?.command).not.toBe(second?.command);

    runToolbarItem(editor, first as NonNullable<typeof first>);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(editor);
  });

  it('keeps the plugins in the order they are given', () => {
    const plugins = [schedulePlugin, notePlugin(), calloutPlugin];
    const editor = build(...plugins.map(scriboPluginExtension));

    expect(insertIds(editor)).toEqual([
      'schedule-item',
      '@eventuras/scribo-markdown/plugin/1/note/note',
      '@eventuras/scribo-markdown/plugin/1/note/note-two',
      'callout',
    ]);
    expect(getMarkdownTransformers(editor).slice(0, 3)).toEqual([
      SCHEDULE_ITEM_TRANSFORMER,
      NOTE_TRANSFORMER,
      CALLOUT_TRANSFORMER,
    ]);

    const reversed = build(...[...plugins].reverse().map(scriboPluginExtension));
    expect(insertIds(reversed)).toEqual([
      'callout',
      '@eventuras/scribo-markdown/plugin/1/note/note',
      '@eventuras/scribo-markdown/plugin/1/note/note-two',
      'schedule-item',
    ]);
  });

  it('accepts two plugins with the same name', () => {
    const editor = build(
      ...[notePlugin(), { name: 'note', toolbarButtons: [] }].map(scriboPluginExtension)
    );

    expect(insertIds(editor)).toEqual([
      '@eventuras/scribo-markdown/plugin/0/note/note',
      '@eventuras/scribo-markdown/plugin/0/note/note-two',
    ]);
  });

  it('keeps a button keyed like a built-in item next to it', () => {
    const onSelect = vi.fn();
    const editor = build(
      BaseExtension,
      scriboPluginExtension({
        name: 'shout',
        toolbarButtons: [{ key: 'bold', label: 'Shout', onSelect }],
      })
    );
    const items = getToolbarItems(editor);

    expect(items.find((item) => item.id === 'bold')?.label).toBe('Bold');
    const shout = items.find((item) => item.label === 'Shout');
    runToolbarItem(editor, shout as NonNullable<typeof shout>);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("uses a plugin's extension as it is, without adding the described fields again", () => {
    const editor = build(scriboPluginExtension(calloutPlugin));

    expect(insertIds(editor)).toEqual(['callout']);
    expect(
      getMarkdownTransformers(editor).filter((transformer) => transformer === CALLOUT_TRANSFORMER)
    ).toHaveLength(1);
    expect(getToolbarItems(editor).find((item) => item.id === 'callout')?.command).toBe(
      INSERT_CALLOUT_COMMAND
    );
  });

  it('works without a toolbar or Markdown', () => {
    const editor = buildEditorFromExtensions(scriboPluginExtension(notePlugin()));

    expect(editor.hasNodes([NoteNode])).toBe(true);
    expect(getToolbarItems(editor)).toEqual([]);
  });
});

describe('callout and schedule as extensions', () => {
  it('still describe themselves as ScriboPlugin objects', () => {
    expect(calloutPlugin).toMatchObject({ name: 'callout', nodes: [expect.any(Function)] });
    expect(calloutPlugin.toolbarButtons?.map((button) => button.label)).toEqual(['Callout']);
    expect(calloutPlugin.transformers).toEqual([CALLOUT_TRANSFORMER]);
    expect(schedulePlugin).toMatchObject({ name: 'schedule', nodes: [expect.any(Function)] });
    expect(schedulePlugin.toolbarButtons?.map((button) => button.label)).toEqual(['Schedule Item']);
    expect(schedulePlugin.transformers).toEqual([SCHEDULE_ITEM_TRANSFORMER]);
  });

  it('insert through commands', () => {
    const editor = build(...[schedulePlugin, calloutPlugin].map(scriboPluginExtension));
    editor.update(
      () => {
        const paragraph = $createParagraphNode().append($createTextNode('Programme'));
        $getRoot().clear().append(paragraph);
        paragraph.select();
      },
      { discrete: true }
    );

    editor.update(() => editor.dispatchCommand(INSERT_CALLOUT_COMMAND, 'WARNING'), {
      discrete: true,
    });
    editor.update(
      () => {
        $getRoot().getFirstChildOrThrow().selectStart();
        editor.dispatchCommand(INSERT_SCHEDULE_ITEM_COMMAND, { time: '09:00', title: 'Talk' });
      },
      { discrete: true }
    );

    expect(exportMarkdown(editor)).toBe('Programme\n\n- **09:00** Talk\n\n> [!WARNING]\n> ');
  });

  it("the plugins' own buttons dispatch the same commands", () => {
    const editor = build(...[schedulePlugin, calloutPlugin].map(scriboPluginExtension));
    const dispatch = vi.spyOn(editor, 'dispatchCommand');

    calloutPlugin.toolbarButtons?.[0]?.onSelect(editor);
    schedulePlugin.toolbarButtons?.[0]?.onSelect(editor);

    expect(dispatch).toHaveBeenCalledWith(INSERT_CALLOUT_COMMAND, 'NOTE');
    expect(dispatch).toHaveBeenCalledWith(INSERT_SCHEDULE_ITEM_COMMAND, undefined);
  });

  it('inserts a block when the selection is on the root, as after a schedule item', () => {
    const editor = build(
      BaseExtension,
      scriboPluginExtension(schedulePlugin),
      scriboPluginExtension(calloutPlugin)
    );
    importMarkdown(editor, 'first\n\nsecond');
    const children = () =>
      editor.getEditorState().read(() =>
        $getRoot()
          .getChildren()
          .map((node) => node.getType())
      );

    // In a browser, the selection lands on the root after a schedule item is
    // inserted. Put it there directly: between the two paragraphs.
    editor.update(() => $getRoot().select(1, 1), { discrete: true });
    editor.update(() => editor.dispatchCommand(INSERT_CALLOUT_COMMAND, 'NOTE'), {
      discrete: true,
    });
    expect(children()).toEqual(['paragraph', 'callout', 'paragraph']);

    editor.update(() => $getRoot().select(0, 0), { discrete: true });
    editor.update(
      () => editor.dispatchCommand(INSERT_SCHEDULE_ITEM_COMMAND, { time: '09:00', title: 'Talk' }),
      { discrete: true }
    );
    expect(children()).toEqual(['schedule-item', 'paragraph', 'callout', 'paragraph']);
  });
});

describe('the Markdown editor preset', () => {
  const plugins = [schedulePlugin, calloutPlugin];
  const buildPreset = () => buildEditorFromExtensions(createMarkdownEditorExtension({ plugins }));

  it('has the plugin transformers followed by exactly the stock ones, as in 0.10', () => {
    expect(getMarkdownTransformers(buildPreset())).toEqual([
      SCHEDULE_ITEM_TRANSFORMER,
      CALLOUT_TRANSFORMER,
      ...TRANSFORMERS,
    ]);
  });

  it('has the toolbar items of 0.10, in order', () => {
    expect(getToolbarItems(buildPreset()).map((item) => `${item.group}:${item.id}`)).toEqual([
      'history:undo',
      'history:redo',
      'block:paragraph',
      'block:h1',
      'block:h2',
      'block:h3',
      'block:h4',
      'block:bullet',
      'block:number',
      'block:quote',
      'block:code',
      'format:bold',
      'format:italic',
      'format:link',
      'insert:schedule-item',
      'insert:callout',
    ]);
  });

  it('takes the language list from Prism but does not load the highlighter', () => {
    const editor = buildPreset();
    const codeBlocks = getPeerDependencyFromEditor<AnyLexicalExtension>(
      editor,
      '@eventuras/scribo-core/CodeBlocks'
    );

    expect(codeBlocks?.output.highlighter.name).toBe('prism');
    expect(codeBlocks?.output.languages).toContainEqual(['typescript', 'TypeScript']);
    expect(getPeerDependencyFromEditor<AnyLexicalExtension>(editor, '@lexical/code')).toBeDefined();
    expect(
      getPeerDependencyFromEditor<AnyLexicalExtension>(editor, '@lexical/code-prism')
    ).toBeUndefined();
  });
});

describe('MarkdownEditor with a third-party ScriboPlugin', () => {
  it('loads its Markdown, shows its button and runs its closure', async () => {
    const onSelect = vi.fn((editor: LexicalEditor) => {
      editor.update(() => {
        $getRoot().append(new NoteNode());
      });
    });
    const rendered = await renderEditor({
      initialMarkdown: '!! remember',
      plugins: [notePlugin(onSelect)],
    });
    expect(outline(rendered.editor)).toEqual(['note', '  text "remember"']);

    await select(rendered.editor);
    const button = screen.getByLabelText('Note');
    expect(button.querySelector('i')?.className).toBe('icon note-icon');
    // A button without an icon class gets the icon it always got.
    expect(screen.getByLabelText('Second note').querySelector('i')?.className).toBe(
      'icon bullet-list'
    );

    await act(async () => {
      fireEvent.click(button);
    });

    expect(onSelect).toHaveBeenCalledWith(rendered.editor);
    expect(outline(rendered.editor)).toEqual(['note', '  text "remember"', 'note']);
    expect(rendered.markdown()).toBe('!! remember\n!! ');
  });
});

describe('MarkdownEditor under React StrictMode', () => {
  it('survives the double mount and still edits', async () => {
    const onChange = vi.fn();
    const capture = createEditorCapture();
    render(
      <StrictMode>
        <MarkdownEditor
          initialMarkdown="hello"
          plugins={[schedulePlugin, calloutPlugin, capture.plugin]}
          onChange={onChange}
        />
      </StrictMode>
    );
    await act(async () => {});
    const editor = capture.getEditor();
    expect(outline(editor)).toEqual(['paragraph', '  text "hello"']);

    await select(editor);
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Callout'));
    });

    expect(onChange).toHaveBeenLastCalledWith('hello\n\n> [!NOTE]\n> ', expect.anything());
    expect(screen.getAllByLabelText('Callout type')).toHaveLength(1);
  });
});
