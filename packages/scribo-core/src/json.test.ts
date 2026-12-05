import { $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import { BaseExtension, emptyDocument, exportJSON, importJSON } from './index';
import { blockTypes, buildEditor, setText } from './testing/editor';

describe('exportJSON and importJSON', () => {
  it('round-trips a document', () => {
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    const json = exportJSON(editor);

    const other = buildEditor(BaseExtension);
    importJSON(other, json);

    expect(exportJSON(other)).toEqual(json);
  });

  it('round-trips the empty document of a new editor', () => {
    const editor = buildEditor(BaseExtension);
    const json = exportJSON(editor);
    expect(json.root.children).toEqual([]);

    importJSON(editor, json);
    expect(exportJSON(editor)).toEqual(json);

    importJSON(editor, JSON.stringify(json));
    expect(exportJSON(editor)).toEqual(json);
  });

  it('replaces a document with an empty one', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');

    importJSON(editor, empty);

    expect(blockTypes(editor)).toEqual([]);
    expect(exportJSON(editor)).toEqual(empty);
    // Nothing of the old document is left to select.
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe('');
    expect(editor.getEditorState()._selection).toBeNull();
  });
});

describe('importJSON with an empty root', () => {
  it("keeps the root's own properties", () => {
    const editor = buildEditor(BaseExtension);
    const json = exportJSON(editor);
    json.root.format = 'center';

    importJSON(editor, json);
    expect(exportJSON(editor)).toEqual(json);
  });

  it('does not keep the properties of the root it replaces', () => {
    const empty = exportJSON(buildEditor(BaseExtension));
    const editor = buildEditor(BaseExtension);
    setText(editor, 'A note');
    editor.update(() => $getRoot().setFormat('center'), { discrete: true });

    importJSON(editor, empty);
    expect(exportJSON(editor)).toEqual(empty);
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
