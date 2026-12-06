// @vitest-environment jsdom
import { BaseExtension, configExtension } from '@eventuras/scribo-core';
import { CodeBlocksExtension } from '@eventuras/scribo-core/extensions/code';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import {
  exportMarkdown,
  getMarkdownTransformers,
  importMarkdown,
  MarkdownExtension,
} from '@eventuras/scribo-core/markdown';
import {
  chordProBlocks,
  formatSongMarkdown,
  parseChordPro,
  SAMPLE_CHORDPRO,
} from '@eventuras/scribo-music-core/song';
import { $createTextNode, $getRoot, $isTextNode, type ElementNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import { ChordsExtension, getSong, songsOf } from './index.js';
import { CHORDPRO_TRANSFORMER } from './markdown.js';
import { blocks, buildEditor, parts, update } from './testing/editor.js';

const SAMPLE = parseChordPro(SAMPLE_CHORDPRO);

function markdownEditor() {
  return buildEditor(
    BaseExtension,
    HeadingExtension,
    CodeBlocksExtension,
    ChordsExtension,
    MarkdownExtension
  );
}

const DOCUMENT = [
  '# Øving torsdag',
  'Vi starter med **denne**:',
  formatSongMarkdown(SAMPLE),
  'Og så litt kode:',
  '```js\nconst a = 1;\n```',
].join('\n\n');

describe('a song in Markdown', () => {
  it('contributes its transformer to the Markdown extension, ahead of the stock ones', () => {
    const transformers = getMarkdownTransformers(markdownEditor());

    expect(transformers[0]).toBe(CHORDPRO_TRANSFORMER);
    expect(transformers.length).toBeGreaterThan(1);
  });

  it('is read from a fenced chordpro block, and other code blocks stay code', () => {
    const editor = markdownEditor();
    importMarkdown(editor, DOCUMENT);

    expect(blocks(editor).slice(0, 4)).toEqual([
      'heading: Øving torsdag',
      'paragraph: Vi starter med denne:',
      'song',
      '  song-section: Vers 1',
    ]);
    expect(blocks(editor).slice(-2)).toEqual(['paragraph: Og så litt kode:', 'code: const a = 1;']);
    expect(getSong(editor)).toEqual(SAMPLE);
    expect(parts(editor, 2, 1).slice(0, 2)).toEqual(['[G]', 'Ferga går klokka ']);
  });

  it('round-trips a document with a song to the same Markdown', () => {
    const editor = markdownEditor();
    importMarkdown(editor, DOCUMENT);
    const once = exportMarkdown(editor);

    expect(once).toBe(DOCUMENT);

    const again = markdownEditor();
    importMarkdown(again, once);
    expect(exportMarkdown(again)).toBe(once);
    expect(getSong(again)).toEqual(SAMPLE);
  });

  it('keeps the title, the meta and the blank lines of the block', () => {
    const editor = markdownEditor();
    const song = [
      '```chordpro',
      '{title: Kaiavisa}',
      '{key: Am}',
      '{capo: 2}',
      '',
      '{start_of_verse: Vers 1}',
      '[Am]Kaffen [G]damper',
      '',
      '[C]Regnet [G]faller',
      '{end_of_verse}',
      '```',
    ].join('\n');
    importMarkdown(editor, song);

    expect(getSong(editor)).toMatchObject({ title: 'Kaiavisa', meta: { key: 'Am', capo: 2 } });
    expect(getSong(editor)?.sections[0]?.lines).toHaveLength(3);
    expect(exportMarkdown(editor)).toBe(song);
  });

  it('writes the song as edited, with the chords as stored', () => {
    const editor = markdownEditor();
    importMarkdown(editor, '```chordpro\n{start_of_verse}\n[C]regn\n{end_of_verse}\n```');
    update(editor, () => {
      const text = $getRoot().getAllTextNodes().at(-1);
      if ($isTextNode(text)) text.insertAfter($createTextNode(' og [G]sol'));
    });

    expect(exportMarkdown(editor)).toBe(
      '```chordpro\n{start_of_verse}\n[C]regn og [G]sol\n{end_of_verse}\n```'
    );
  });

  it('reads an unclosed block to the end, and two songs as two', () => {
    const editor = markdownEditor();
    importMarkdown(editor, '```chordpro\n[C]en\n```\n\n```chordpro\n[G]to\n[D]tre');

    // Lines outside a section need no heading.
    expect(blocks(editor)).toEqual([
      'song',
      '  song-line: [C]en',
      'song',
      '  song-line: [G]to',
      '  song-line: [D]tre',
    ]);
    expect(exportMarkdown(editor)).toBe(
      '```chordpro\n[C]en\n```\n\n```chordpro\n[G]to\n[D]tre\n```'
    );
  });

  it('is found in the exported Markdown and the exported JSON alike', () => {
    const editor = markdownEditor();
    importMarkdown(editor, DOCUMENT);

    expect(chordProBlocks(exportMarkdown(editor)).map((block) => parseChordPro(block))).toEqual([
      SAMPLE,
    ]);
    expect(songsOf(editor.getEditorState().toJSON())).toEqual([SAMPLE]);
  });

  it('starts an empty song when the opening fence and a space are typed', async () => {
    const editor = markdownEditor();
    const type = (text: string) =>
      update(editor, () => {
        const paragraph = $getRoot().getFirstChildOrThrow<ElementNode>();
        paragraph.clear().append($createTextNode(text));
        paragraph.selectEnd();
      });
    update(editor, () => $getRoot().selectEnd());
    type('```chordpro');
    // The shortcut runs on the space after the fence, in an update of its own.
    type('```chordpro ');
    await Promise.resolve();
    update(editor, () => {});

    expect(blocks(editor)).toEqual(['song', '  song-line: ']);
  });

  it('is left as a code block without the chords extension', () => {
    const editor = buildEditor(BaseExtension, CodeBlocksExtension, MarkdownExtension);
    importMarkdown(editor, '```chordpro\n[C]regn\n```');

    expect(blocks(editor)).toEqual(['code: [C]regn']);
    expect(exportMarkdown(editor)).toBe('```chordpro\n[C]regn\n```');
  });

  it('needs no Markdown: the extension builds without the Markdown extension', () => {
    const editor = buildEditor(
      BaseExtension,
      configExtension(ChordsExtension, { sectionLabels: { verse: 'Vers' } })
    );

    expect(blocks(editor)).toEqual([]);
  });
});
