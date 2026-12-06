// @vitest-environment jsdom
import { BaseExtension, exportJSON } from '@eventuras/scribo-core';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $createSongLineNode,
  $createSongNode,
  $createSongSectionNode,
  $getSongNodes,
  ChordsExtension,
  setChordsView,
} from './index.js';
import { blocks, buildEditor, parts, read, update } from './testing/editor.js';

/** An editor with one song of one line with the text. */
function lineEditor(text: string, key?: string) {
  const editor = buildEditor(BaseExtension, ChordsExtension);
  update(editor, () => {
    const line = $createSongLineNode().append($createTextNode(text));
    $getRoot()
      .clear()
      .append($createSongNode('', key ? { key } : {}).append(line));
  });
  return editor;
}

/** Sets the text of the first text node of the line, as typing does, with the caret at `caret`. */
function type(editor: ReturnType<typeof lineEditor>, text: string, caret = text.length) {
  update(editor, () => {
    const node = $getSongNodes()[0]?.getFirstDescendant();
    if (!$isTextNode(node)) throw new Error('No text to type in');
    node.setTextContent(text);
    node.select(caret, caret);
  });
}

describe('typing a chord in brackets', () => {
  it('makes a chord in a song line and keeps the text around it', () => {
    const editor = lineEditor('kaffe ');
    type(editor, 'kaffe [Am]og kopp');

    expect(parts(editor, 0, 0)).toEqual(['kaffe ', '[Am]', 'og kopp']);
  });

  it('makes every chord of a pasted line', () => {
    const editor = lineEditor('[G]Kaffen [D]er [Em]klar');

    expect(parts(editor, 0, 0)).toEqual(['[G]', 'Kaffen ', '[D]', 'er ', '[Em]', 'klar']);
  });

  it('stores a typed H as B, and leaves what is no chord as text', () => {
    const editor = lineEditor('[Hm7] og [hei] og [*Rolig]');

    expect(parts(editor, 0, 0)).toEqual(['[Bm7]', ' og [hei] og ', '[*Rolig]']);
  });

  it('reads a bare B as B flat in the mixed notation, and as B in the English one', () => {
    expect(parts(lineEditor('[B]'), 0, 0)).toEqual(['[Bb]']);

    const editor = lineEditor('x');
    setChordsView(editor, { transpose: 0, capo: 0, notation: 'english' });
    type(editor, '[B]');
    expect(parts(editor, 0, 0)).toEqual(['[B]']);
  });

  it('leaves brackets alone outside song lines', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot()
        .clear()
        .append(
          $createParagraphNode().append($createTextNode('[Am] i et avsnitt')),
          $createSongNode().append(
            $createSongSectionNode('verse').append($createTextNode('[Am]')),
            $createSongLineNode()
          )
        );
    });

    expect(blocks(editor)).toEqual([
      'paragraph: [Am] i et avsnitt',
      'song',
      '  song-section: [Am]',
      '  song-line: ',
    ]);
    // Two text nodes, and no chord beside them.
    expect(read(editor, () => $getRoot().getAllTextNodes().length)).toBe(2);
    expect(parts(editor, 0)).toEqual(['[Am] i et avsnitt']);
    expect(parts(editor, 1, 0)).toEqual(['[Am]']);
  });

  it('puts the caret right after the chord, mid-line too', () => {
    const editor = lineEditor('kaffe og kopp');
    // The caret stands right after the closing bracket, as when it was typed.
    type(editor, 'kaffe [Am]og kopp', 'kaffe [Am]'.length);

    const caret = read(editor, () => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return null;
      const node = selection.anchor.getNode();
      return [node.getTextContent(), selection.anchor.offset, selection.isCollapsed()];
    });
    expect(caret).toEqual(['og kopp', 0, true]);
  });

  it('leaves the caret where it was when the chord is made elsewhere', () => {
    const editor = lineEditor('x');
    type(editor, '[Am]kaffe og kopp', '[Am]kaffe'.length);

    const caret = read(editor, () => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return null;
      return [selection.anchor.getNode().getTextContent(), selection.anchor.offset];
    });
    expect(caret).toEqual(['kaffe og kopp', 'kaffe'.length]);
  });
});

describe('typing a chord under a view', () => {
  it('stores the chord with the shift of the view undone', () => {
    const editor = lineEditor('x', 'C');
    // Shown two semitones up: a typed Em is the stored Dm.
    setChordsView(editor, { transpose: 2, capo: 0, notation: 'mixed' });
    type(editor, '[Em]regn');

    expect(parts(editor, 0, 0)).toEqual(['[Dm]', 'regn']);
  });

  it('stores the sounding chord for a shape typed with a capo', () => {
    const editor = lineEditor('x', 'A');
    setChordsView(editor, { transpose: 0, capo: 2, notation: 'mixed' });
    type(editor, '[G]regn');

    expect(parts(editor, 0, 0)).toEqual(['[A]', 'regn']);
  });

  it('spells the stored chord for the key of the song', () => {
    const flat = lineEditor('x', 'F');
    setChordsView(flat, { transpose: 2, capo: 0, notation: 'english' });
    type(flat, '[C]regn');
    expect(parts(flat, 0, 0)).toEqual(['[Bb]', 'regn']);

    const sharp = lineEditor('x', 'G');
    setChordsView(sharp, { transpose: 1, capo: 0, notation: 'english' });
    type(sharp, '[G]regn');
    expect(parts(sharp, 0, 0)).toEqual(['[F#]', 'regn']);
  });
});

describe('the view settings', () => {
  it('never change the document', () => {
    const editor = lineEditor('[G]Kaffen [B7]er klar', 'G');
    const before = JSON.stringify(exportJSON(editor));
    const state = editor.getEditorState();
    let updates = 0;
    const stop = editor.registerUpdateListener(() => {
      updates += 1;
    });

    setChordsView(editor, { transpose: 3, capo: 2, notation: 'nordic' });
    setChordsView(editor, (view) => ({ ...view, transpose: view.transpose - 5 }));
    stop();

    expect(JSON.stringify(exportJSON(editor))).toBe(before);
    expect(editor.getEditorState()).toBe(state);
    expect(updates).toBe(0);
  });
});
