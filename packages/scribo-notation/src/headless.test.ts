// @vitest-environment node
import { BaseExtension, buildEditorFromExtensions, defineExtension } from '@eventuras/scribo-core';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { layoutPart, parsePart } from '@eventuras/scribo-music-core/score';
import { $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $createNotationNode,
  $isNotationNode,
  NotationExtension,
  notationFacts,
  readNotation,
} from './index.js';

// Made up for these tests.
const MELODY = '3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.';

/**
 * The Lexical entry on a server: Node, no DOM, no React. An import of React
 * or a touch of `document` anywhere in what `./index` loads fails this file.
 */
describe('the notation extension without a DOM or React', () => {
  it('runs where there is no document', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
  });

  it('builds an editor, holds a block and draws nothing', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, NotationExtension] })
    );
    editor.update(() => $getRoot().clear().append($createNotationNode(MELODY)), {
      discrete: true,
    });

    const decorations = editor.getEditorState().read(() =>
      $getRoot()
        .getChildren()
        .filter($isNotationNode)
        .map((node) => node.decorate(editor))
    );
    expect(decorations).toEqual([null]);
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe(MELODY);
    editor.dispose();
  });

  it('stores the source as written, and the view only when one is asked for', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, NotationExtension] })
    );
    editor.update(
      () =>
        $getRoot()
          .clear()
          .append($createNotationNode(MELODY), $createNotationNode('q q h | w', 'rhythm')),
      { discrete: true }
    );
    const state = editor.getEditorState().toJSON();

    expect(state.root.children).toEqual([
      { type: 'notation', version: 1, source: MELODY },
      { type: 'notation', version: 1, source: 'q q h | w', view: 'rhythm' },
    ]);
    const again = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, NotationExtension] })
    );
    again.setEditorState(again.parseEditorState(JSON.stringify(state)));
    expect(again.getEditorState().toJSON()).toEqual(state);
    editor.dispose();
    again.dispose();
  });

  it('reads a stored view it does not know as none, and a missing source as empty', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, NotationExtension] })
    );
    const state = {
      root: {
        type: 'root',
        version: 1,
        children: [{ type: 'notation', version: 1, view: 'tab' }],
        direction: null,
        format: '',
        indent: 0,
      },
    };
    editor.setEditorState(editor.parseEditorState(JSON.stringify(state)));

    expect(editor.getEditorState().toJSON().root.children).toEqual([
      { type: 'notation', version: 1, source: '' },
    ]);
    editor.dispose();
  });

  it('converts Markdown with notation on a server, and lays the music out with no DOM', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({
        name: '[headless]',
        dependencies: [BaseExtension, NotationExtension, MarkdownExtension],
      })
    );
    const markdown = `Before.\n\n\`\`\`notation\n${MELODY}\n\`\`\``;
    importMarkdown(editor, markdown);

    expect(exportMarkdown(editor)).toBe(markdown);
    const reading = readNotation(MELODY);
    if (!reading.ok) throw new Error(reading.message);
    expect(notationFacts(reading.part, reading.view)).toEqual({
      time: '3/4',
      bars: 4,
      view: 'staff',
    });
    const layout = layoutPart(parsePart(MELODY), { view: 'staff', width: 600 });
    expect(layout.glyphs.length).toBeGreaterThan(20);
    editor.dispose();
  });
});
