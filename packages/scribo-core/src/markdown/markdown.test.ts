// @vitest-environment jsdom
import { TEXT_FORMAT_TRANSFORMERS, TRANSFORMERS } from '@lexical/markdown';
import {
  $createRangeSelection,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $setSelection,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import { CodeBlocksExtension } from '../extensions/code.js';
import { HeadingExtension } from '../extensions/heading.js';
import { LinksExtension } from '../extensions/link.js';
import { ListsExtension } from '../extensions/list.js';
import { QuoteExtension } from '../extensions/quote.js';
import { BaseExtension, configExtension } from '../index.js';
import { blockTypes, buildEditor } from '../testing/editor.js';
import {
  $exportMarkdown,
  $importMarkdown,
  exportMarkdown,
  getMarkdownTransformers,
  importMarkdown,
  MarkdownExtension,
} from './index.js';

const ENTRIES = [
  HeadingExtension,
  QuoteExtension,
  ListsExtension,
  LinksExtension,
  CodeBlocksExtension,
];

const DOCUMENT = [
  '# Title',
  'Some **bold**, *italic*, ~~struck~~ and `code` with a [link](https://example.com)',
  '- one\n- two',
  '1. first',
  '> quote',
  '```js\nconst a = 1;\n```',
].join('\n\n');

describe('the Markdown extension', () => {
  it("collects exactly Lexical's stock transformers when every entry is loaded", () => {
    const editor = buildEditor(BaseExtension, ...ENTRIES, MarkdownExtension);

    expect(getMarkdownTransformers(editor)).toEqual(TRANSFORMERS);
  });

  it('has only the text formats with the base alone', () => {
    const editor = buildEditor(BaseExtension, MarkdownExtension);

    expect(getMarkdownTransformers(editor)).toEqual(TEXT_FORMAT_TRANSFORMERS);

    importMarkdown(editor, '# Not a heading\n\n**bold**');
    expect(blockTypes(editor)).toEqual(['paragraph', 'paragraph']);
    expect(exportMarkdown(editor)).toBe('# Not a heading\n\n**bold**');
  });

  it('adds the transformers of just the entries that are loaded', () => {
    const editor = buildEditor(MarkdownExtension, HeadingExtension, ListsExtension);

    importMarkdown(editor, '# Heading\n\n- item\n\n> not a quote');
    expect(blockTypes(editor)).toEqual(['heading', 'list', 'paragraph']);
  });

  it('can leave the stock transformers out', () => {
    const editor = buildEditor(
      BaseExtension,
      ...ENTRIES,
      configExtension(MarkdownExtension, { stock: false })
    );

    expect(getMarkdownTransformers(editor)).toEqual([]);
  });

  it('round-trips a document through import and export', () => {
    const editor = buildEditor(BaseExtension, ...ENTRIES, MarkdownExtension);
    importMarkdown(editor, DOCUMENT);

    expect(blockTypes(editor)).toEqual(['heading', 'paragraph', 'list', 'list', 'quote', 'code']);
    expect(exportMarkdown(editor)).toBe(DOCUMENT);
  });

  it('imports and exports inside an update, also into one node', () => {
    const editor = buildEditor(BaseExtension, ...ENTRIES, MarkdownExtension);
    let markdown = '';
    editor.update(
      () => {
        $importMarkdown('> quoted');
        const quote = $getRoot().getFirstChildOrThrow();
        if ($isElementNode(quote)) $importMarkdown('**replaced**', quote);
        markdown = $exportMarkdown();
      },
      { discrete: true }
    );

    expect(markdown).toBe('> **replaced**');
  });

  function type(editor: ReturnType<typeof buildEditor>, text: string) {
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

  function startTyping(editor: ReturnType<typeof buildEditor>) {
    editor.setRootElement(document.createElement('div'));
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

  it('turns typed Markdown into formatting', () => {
    const editor = buildEditor(BaseExtension, ...ENTRIES, MarkdownExtension);
    startTyping(editor);
    type(editor, '## Title');

    expect(blockTypes(editor)).toEqual(['heading']);
    expect(exportMarkdown(editor)).toBe('## Title');
  });

  it('leaves typed Markdown alone with shortcuts off', () => {
    const editor = buildEditor(
      BaseExtension,
      ...ENTRIES,
      configExtension(MarkdownExtension, { shortcuts: false })
    );
    startTyping(editor);
    type(editor, '## Title');

    expect(blockTypes(editor)).toEqual(['paragraph']);
  });
});
