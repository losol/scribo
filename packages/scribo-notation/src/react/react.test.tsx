// @vitest-environment jsdom
import { BaseExtension, ToolbarExtension } from '@eventuras/scribo-core';
import { Toolbar } from '@eventuras/scribo-react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isNodeSelection,
  type AnyLexicalExtensionArgument,
  defineExtension,
  type LexicalEditor,
  UNDO_COMMAND,
} from 'lexical';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { $selectNode, EDIT_NOTATION_COMMAND } from '../commands.js';
import { getEditingNotation } from '../editing.js';
import { $createNotationNode, $isNotationNode } from '../nodes.js';
import { DEFAULT_NOTATION_LABELS, NotationLabelsContext, NotationReactExtension } from './index.js';

afterEach(cleanup);

// jsdom has no layout; Lexical asks for these when it scrolls to the selection.
if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}

// Made up for these tests.
const MELODY = '3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.';
const RHYTHM = '4/4 | q q h | e e e e q rq';
const BROKEN = '4/4 | q q q | h h';

async function mount(
  dependencies: AnyLexicalExtensionArgument[],
  sources: string[],
  children?: ReactNode
) {
  let editor: LexicalEditor | undefined;
  const Capture = () => {
    editor = useLexicalComposerContext()[0];
    return null;
  };
  const extension = defineExtension({
    name: '[test]',
    dependencies,
    $initialEditorState: () => {
      $getRoot().append(
        $createParagraphNode(),
        ...sources.map((source) => $createNotationNode(source)),
        $createParagraphNode()
      );
    },
  });
  const view = render(
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      {children}
      <ContentEditable />
      <Capture />
    </LexicalExtensionComposer>
  );
  await act(async () => {});
  if (!editor) throw new Error('The editor was not captured');
  return { editor, container: view.container };
}

const EDITOR = [BaseExtension, NotationReactExtension];

const sources = (editor: LexicalEditor) =>
  editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .filter($isNotationNode)
      .map((node) => node.getSource())
  );

const stored = (editor: LexicalEditor) => JSON.stringify(editor.getEditorState().toJSON());

describe('a notation block in the editor', () => {
  it('draws the score, with a text alternative that names the time signature and the bars', async () => {
    const { container } = await mount(EDITOR, [MELODY, RHYTHM]);

    const blocks = screen.getAllByRole('group', { name: 'Music notation' });
    expect(blocks).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'Melody in 3/4, 4 bars' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Rhythm in 4/4, 2 bars' })).toBeTruthy();
    // On a staff, with its clef; the rhythm on one line, without.
    expect(container.querySelectorAll('[data-view="staff"] [data-glyph="clef"]').length).toBe(1);
    expect(container.querySelectorAll('[data-view="rhythm"] [data-glyph="clef"]').length).toBe(0);
    // Inside the block's element, which Lexical keeps out of the editable text.
    const element = container.querySelector('.scribo-notation-block') as HTMLElement;
    expect(element.contentEditable).toBe('false');
    expect(within(element).getByRole('button', { name: 'Edit' })).toBeTruthy();
  });

  it('shows a source that does not read as its text, and says what is wrong', async () => {
    const { container } = await mount(EDITOR, [BROKEN]);

    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('.scribo-notation-source')?.textContent).toBe(BROKEN);
    expect(container.querySelector('.scribo-notation-error')?.textContent).toBe(
      'This notation does not read: bar 1: adds up to 3/4, not 1/1.'
    );
    expect(container.querySelector('.scribo-notation')?.getAttribute('data-state')).toBe('error');
  });

  it('opens the source with a click, draws what is typed, and writes it when the field is left', async () => {
    const { editor, container } = await mount(EDITOR, [RHYTHM]);

    await act(async () => {
      fireEvent.click(container.querySelector('.scribo-notation-picture') as HTMLElement);
    });
    const field = screen.getByRole('textbox', { name: 'Notation source' }) as HTMLTextAreaElement;
    expect(field.value).toBe(RHYTHM);
    expect(document.activeElement).toBe(field);

    // A mistake is said at once, and the field is marked; nothing is written yet.
    await act(async () => fireEvent.change(field, { target: { value: '4/4 | q q' } }));
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(
      screen.getByText('This notation does not read: bar 1: adds up to 1/2, not 1/1.')
    ).toBeTruthy();
    await act(async () => fireEvent.change(field, { target: { value: '3/4 | q q q | h.' } }));
    expect(field.getAttribute('aria-invalid')).toBe('false');
    expect(screen.getByRole('img', { name: 'Rhythm in 3/4, 2 bars' })).toBeTruthy();
    expect(sources(editor)).toEqual([RHYTHM]);

    await act(async () => fireEvent.blur(field));
    expect(screen.queryByRole('textbox', { name: 'Notation source' })).toBeNull();
    expect(sources(editor)).toEqual(['3/4 | q q q | h.']);
    expect(screen.getByRole('img', { name: 'Rhythm in 3/4, 2 bars' })).toBeTruthy();
  });

  it('closes with Escape, keeps what was typed, and leaves the block selected', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    const field = screen.getByRole('textbox', { name: 'Notation source' });
    await act(async () => fireEvent.change(field, { target: { value: 'w | w' } }));
    await act(async () => fireEvent.keyDown(field, { key: 'Escape' }));

    expect(screen.queryByRole('textbox', { name: 'Notation source' })).toBeNull();
    expect(sources(editor)).toEqual(['w | w']);
    expect(getEditingNotation(editor)).toBeNull();
    const selected = editor.getEditorState().read(() => {
      const selection = $getSelection();
      return $isNodeSelection(selection) && $isNotationNode(selection.getNodes()[0]);
    });
    expect(selected).toBe(true);
    expect(document.querySelector('.scribo-notation')?.hasAttribute('data-selected')).toBe(true);
  });

  it('closes with Ctrl+Enter, and keeps Enter and Backspace in the field away from the editor', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    const field = screen.getByRole('textbox', { name: 'Notation source' });
    const before = stored(editor);

    // Lexical would add a paragraph for Enter, and remove the block for Backspace.
    await act(async () => {
      fireEvent.keyDown(field, { key: 'Enter' });
      fireEvent.keyDown(field, { key: 'Backspace' });
      fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    });
    expect(stored(editor)).toBe(before);
    expect(screen.getByRole('textbox', { name: 'Notation source' })).toBeTruthy();

    await act(async () => fireEvent.change(field, { target: { value: 'h h' } }));
    await act(async () => fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true }));
    expect(screen.queryByRole('textbox', { name: 'Notation source' })).toBeNull();
    expect(sources(editor)).toEqual(['h h']);
  });

  it('writes an edit as one step that undo takes back', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    const field = screen.getByRole('textbox', { name: 'Notation source' });
    await act(async () => fireEvent.change(field, { target: { value: 'w' } }));
    await act(async () => fireEvent.change(field, { target: { value: 'w | w' } }));
    await act(async () => fireEvent.blur(field));
    expect(sources(editor)).toEqual(['w | w']);

    await act(async () => {
      editor.dispatchCommand(UNDO_COMMAND, undefined);
    });
    expect(sources(editor)).toEqual([RHYTHM]);
  });

  it('writes what was typed when another block is opened, as one step undo takes back', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM, MELODY]);
    const [first, second] = screen.getAllByRole('button', { name: 'Edit' });
    await act(async () => fireEvent.click(first!));
    const field = screen.getByRole('textbox', { name: 'Notation source' });
    await act(async () => fireEvent.change(field, { target: { value: 'w | w' } }));

    // The other block is opened by command, with no blur and no closing key.
    const keys = editor.getEditorState().read(() =>
      $getRoot()
        .getChildren()
        .filter($isNotationNode)
        .map((node) => node.getKey())
    );
    await act(async () => {
      editor.dispatchCommand(EDIT_NOTATION_COMMAND, keys[1]);
    });
    expect(getEditingNotation(editor)).toBe(keys[1]);
    expect(sources(editor)).toEqual(['w | w', MELODY]);
    expect(second).toBeDefined();

    await act(async () => {
      editor.dispatchCommand(UNDO_COMMAND, undefined);
    });
    expect(sources(editor)).toEqual([RHYTHM, MELODY]);
  });

  it('writes what was typed when the editor is made read-only', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    const field = screen.getByRole('textbox', { name: 'Notation source' });
    await act(async () => fireEvent.change(field, { target: { value: 'h h | w' } }));

    await act(async () => editor.setEditable(false));
    expect(screen.queryByRole('textbox', { name: 'Notation source' })).toBeNull();
    expect(sources(editor)).toEqual(['h h | w']);
    expect(screen.getByRole('img', { name: 'Rhythm in 4/4, 2 bars' })).toBeTruthy();
  });

  it('writes nothing when a block is closed with nothing typed', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    const before = stored(editor);
    await act(async () => editor.setEditable(false));
    expect(stored(editor)).toBe(before);
  });

  it('opens with Enter on a selected block, the keyboard’s way in', async () => {
    const { editor } = await mount(EDITOR, [RHYTHM]);
    // Select the block as the arrow keys do, then Enter on the editor.
    await act(async () => {
      editor.update(() => {
        const node = $getRoot().getChildren().find($isNotationNode);
        if (node) $selectNode(node);
      });
    });
    const root = editor.getRootElement() as HTMLElement;
    await act(async () => fireEvent.keyDown(root, { key: 'Enter' }));

    const field = screen.getByRole('textbox', { name: 'Notation source' });
    expect(document.activeElement).toBe(field);
    expect(sources(editor)).toEqual([RHYTHM]);
  });

  it('cannot be opened in a read-only editor, and still has its text alternative', async () => {
    const { editor, container } = await mount(EDITOR, [MELODY]);
    await act(async () => editor.setEditable(false));

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    await act(async () => {
      fireEvent.click(container.querySelector('.scribo-notation-picture') as HTMLElement);
    });
    expect(screen.queryByRole('textbox', { name: 'Notation source' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Melody in 3/4, 4 bars' })).toBeTruthy();
  });

  it('takes its words from the labels context around the editor', async () => {
    expect(DEFAULT_NOTATION_LABELS.block).toBe('Music notation');
    let editor: LexicalEditor | undefined;
    const Capture = () => {
      editor = useLexicalComposerContext()[0];
      return null;
    };
    render(
      <NotationLabelsContext.Provider
        value={{
          block: 'Noter',
          edit: 'Rediger',
          describe: ({ time, bars }) => `Noter i ${time}, ${bars} takter`,
        }}
      >
        <LexicalExtensionComposer
          extension={defineExtension({
            name: '[labels]',
            dependencies: [BaseExtension, NotationReactExtension],
            $initialEditorState: () => {
              $getRoot().append($createNotationNode(MELODY));
            },
          })}
          contentEditable={null}
        >
          <ContentEditable />
          <Capture />
        </LexicalExtensionComposer>
      </NotationLabelsContext.Provider>
    );
    await act(async () => {});
    expect(editor).toBeDefined();
    expect(screen.getByRole('group', { name: 'Noter' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rediger' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Noter i 3/4, 4 takter' })).toBeTruthy();
  });
});

describe('the notation item in the toolbar of @eventuras/scribo-react', () => {
  it('inserts a block at the caret and opens its source, focused', async () => {
    const { editor } = await mount(
      [BaseExtension, NotationReactExtension, ToolbarExtension],
      [],
      <Toolbar />
    );
    await act(async () => {
      editor.update(() => $getRoot().getFirstChildOrThrow().selectStart());
    });

    const button = screen.getByRole('button', { name: 'Notation' });
    expect(button.getAttribute('data-icon')).toBe('notation');
    await act(async () => fireEvent.click(button));

    const field = screen.getByRole('textbox', { name: 'Notation source' }) as HTMLTextAreaElement;
    expect(field.value).toBe('4/4 | q q q q');
    expect(document.activeElement).toBe(field);
    expect(sources(editor)).toEqual(['4/4 | q q q q']);
  });
});
