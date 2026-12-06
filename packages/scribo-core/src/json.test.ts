// @vitest-environment jsdom
import {
  $createParagraphNode,
  $getRoot,
  defineExtension,
  REDO_COMMAND,
  UNDO_COMMAND,
} from 'lexical';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseExtension, emptyDocument, exportJSON, importJSON } from './index.js';
import { blockTypes, buildEditor, setText } from './testing/editor.js';

describe('exportJSON and importJSON', () => {
  it('round-trips a document', () => {
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    const json = exportJSON(editor);

    const other = buildEditor(BaseExtension);
    importJSON(other, json);

    expect(exportJSON(other)).toEqual(json);
  });

  it('imports the empty document of a new editor as one empty paragraph', () => {
    const editor = buildEditor(BaseExtension);
    const json = exportJSON(editor);
    expect(json.root.children).toEqual([]);

    importJSON(editor, json);
    expect(exportJSON(editor)).toEqual(emptyDocument());

    // From there on the document round-trips exactly.
    importJSON(editor, JSON.stringify(json));
    expect(exportJSON(editor)).toEqual(emptyDocument());
    importJSON(editor, exportJSON(editor));
    expect(exportJSON(editor)).toEqual(emptyDocument());
  });

  it('replaces a document with an empty one', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');

    importJSON(editor, empty);

    expect(blockTypes(editor)).toEqual(['paragraph']);
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe('');
  });
});

describe('importJSON with an empty root', () => {
  it("keeps the root's own properties", () => {
    const editor = buildEditor(BaseExtension);
    const json = exportJSON(editor);
    json.root.format = 'center';

    importJSON(editor, json);

    const expected = emptyDocument();
    expected.root.format = 'center';
    expect(exportJSON(editor)).toEqual(expected);
  });

  it('does not keep the properties of the root it replaces', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    editor.update(() => $getRoot().setFormat('center'), { discrete: true });

    importJSON(editor, empty);
    expect(exportJSON(editor)).toEqual(emptyDocument());
  });

  it('does not change the JSON it is given', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    importJSON(buildEditor(BaseExtension), empty);

    expect(empty.root.children).toEqual([]);
  });
});

describe('emptyDocument', () => {
  it('is one empty paragraph, in the exact form the editor exports', () => {
    const editor = buildEditor(BaseExtension);
    importJSON(editor, emptyDocument());

    expect(blockTypes(editor)).toEqual(['paragraph']);
    expect(exportJSON(editor)).toEqual(emptyDocument());
  });

  it('returns a new object each time', () => {
    const first = emptyDocument();
    first.root.children.length = 0;

    expect(emptyDocument().root.children).toHaveLength(1);
  });
});

describe('importJSON and what it must not break', () => {
  it('keeps the document when the JSON has a node the editor does not know', () => {
    // An app that logs errors instead of throwing them.
    const editor = buildEditor(BaseExtension, defineExtension({ name: '[quiet]', onError() {} }));
    setText(editor, 'A note');
    const json = exportJSON(editor);
    const unknown = { root: { ...json.root, children: [{ type: 'no-such-node', version: 1 }] } };

    try {
      importJSON(editor, unknown);
    } catch {
      // Throwing is fine; losing the note is not.
    }

    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe('A note');
  });

  function typeInto(editor: ReturnType<typeof buildEditor>, text: string) {
    editor.update(
      () => {
        const root = $getRoot();
        if (root.isEmpty()) root.append($createParagraphNode());
        root.selectEnd().insertText(text);
      },
      { discrete: true }
    );
  }
  const textOf = (editor: ReturnType<typeof buildEditor>) =>
    editor.getEditorState().read(() => $getRoot().getTextContent());
  const run = (editor: ReturnType<typeof buildEditor>, command: typeof UNDO_COMMAND) =>
    editor.update(() => editor.dispatchCommand(command, undefined), { discrete: true });

  // History is off without a window, hence jsdom for this file. It merges
  // edits that come close together, so let time pass.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const later = () => vi.advanceTimersByTime(5000);

  it('can undo an edit made after importing an empty document', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    later();
    importJSON(editor, empty);
    later();
    typeInto(editor, 'New');
    later();

    expect(() => run(editor, UNDO_COMMAND)).not.toThrow();
    expect(textOf(editor)).toBe('');
  });

  it('can undo and redo importing an empty document', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    later();
    importJSON(editor, empty);
    later();

    expect(() => run(editor, UNDO_COMMAND)).not.toThrow();
    expect(textOf(editor)).toBe('A note');
    expect(() => run(editor, REDO_COMMAND)).not.toThrow();
    expect(textOf(editor)).toBe('');
    typeInto(editor, 'New');
    later();
    expect(() => run(editor, UNDO_COMMAND)).not.toThrow();
    expect(textOf(editor)).toBe('');
    expect(() => run(editor, REDO_COMMAND)).not.toThrow();
    expect(textOf(editor)).toBe('New');
  });
});
