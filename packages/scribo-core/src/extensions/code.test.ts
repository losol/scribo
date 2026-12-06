// @vitest-environment jsdom
import { $isCodeHighlightNode, $isCodeNode, CodeNode } from '@lexical/code-core';
import { $getRoot, type AnyLexicalExtension, defineExtension, type LexicalEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  BaseExtension,
  getPeerDependencyFromEditor,
  getToolbarItems,
  ToolbarExtension,
} from '../index.js';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '../markdown/index.js';
import { buildEditor } from '../testing/editor.js';
import {
  $getSelectedCodeLanguage,
  type CodeBlocksExtension,
  type CodeHighlighter,
  codeBlocks,
  SET_CODE_LANGUAGE_COMMAND,
} from './code.js';

let highlightRuns = 0;

/** A stand-in highlighter: it only counts the code blocks it is shown. */
const TestHighlightExtension = defineExtension({
  name: 'test/Highlight',
  register: (editor) =>
    editor.registerNodeTransform(CodeNode, () => {
      highlightRuns += 1;
    }),
});

const testHighlighter: CodeHighlighter = {
  name: 'test',
  extension: TestHighlightExtension,
  languages: [
    ['js', 'JavaScript'],
    ['typescript', 'TypeScript'],
  ],
  normalizeLanguage: (language) => (language === 'ts' ? 'typescript' : language),
};

function output(editor: LexicalEditor) {
  const codeBlocksPeer = getPeerDependencyFromEditor<typeof CodeBlocksExtension>(
    editor,
    '@eventuras/scribo-core/CodeBlocks'
  );
  if (!codeBlocksPeer) throw new Error('The editor has no code blocks');
  return codeBlocksPeer.output;
}

function selectedLanguage(editor: LexicalEditor): string | null {
  return editor.getEditorState().read($getSelectedCodeLanguage, { editor });
}

function selectCode(editor: LexicalEditor) {
  editor.update(() => $getRoot().selectEnd(), { discrete: true });
}

describe('code blocks without a highlighter', () => {
  const build = () =>
    buildEditor(BaseExtension, ...codeBlocks(), ToolbarExtension, MarkdownExtension);

  it('are plain: the fence round-trips and the language is kept', () => {
    const editor = build();
    importMarkdown(editor, '```ts\nconst a = 1;\n```');

    editor.getEditorState().read(() => {
      const code = $getRoot().getFirstChildOrThrow();
      expect($isCodeNode(code)).toBe(true);
      expect($getRoot().getAllTextNodes().some($isCodeHighlightNode)).toBe(false);
    });
    expect(exportMarkdown(editor)).toBe('```ts\nconst a = 1;\n```');
  });

  it('offer no languages to pick from', () => {
    const editor = build();
    importMarkdown(editor, '```ts\ncode\n```');
    selectCode(editor);

    expect(output(editor).highlighter).toBeNull();
    expect(output(editor).languages).toEqual([]);
    expect(output(editor).getLanguageLabel('ts')).toBe('ts');
    expect(selectedLanguage(editor)).toBe('ts');
  });

  it('add the code block item to the toolbar', () => {
    expect(getToolbarItems(build()).map((item) => item.id)).toContain('code');
  });
});

describe('code blocks with a highlighter', () => {
  it('take the language list and the normalisation from it', () => {
    const editor = buildEditor(...codeBlocks({ highlighter: testHighlighter }), MarkdownExtension);
    importMarkdown(editor, '```ts\ncode\n```\n\ntext');

    expect(output(editor).highlighter).toBe(testHighlighter);
    expect(output(editor).languages).toEqual(testHighlighter.languages);
    expect(output(editor).getLanguageLabel('ts')).toBe('TypeScript');
    expect(output(editor).getLanguageLabel('cobol')).toBe('cobol');

    // Outside a code block there is no language.
    selectCode(editor);
    expect(selectedLanguage(editor)).toBeNull();

    editor.update(() => $getRoot().selectStart(), { discrete: true });
    expect(selectedLanguage(editor)).toBe('typescript');
  });

  it('set the language of the selected block with a command', () => {
    const editor = buildEditor(...codeBlocks({ highlighter: testHighlighter }), MarkdownExtension);
    importMarkdown(editor, '```\ncode\n```');
    selectCode(editor);
    expect(selectedLanguage(editor)).toBe('');

    editor.update(() => editor.dispatchCommand(SET_CODE_LANGUAGE_COMMAND, 'js'), {
      discrete: true,
    });
    expect(exportMarkdown(editor)).toBe('```js\ncode\n```');
  });

  it('leave the language alone while the editor is read-only', () => {
    const editor = buildEditor(...codeBlocks({ highlighter: testHighlighter }), MarkdownExtension);
    importMarkdown(editor, '```\ncode\n```');
    selectCode(editor);
    editor.setEditable(false);

    editor.update(() => editor.dispatchCommand(SET_CODE_LANGUAGE_COMMAND, 'js'), {
      discrete: true,
    });
    expect(exportMarkdown(editor)).toBe('```\ncode\n```');
  });

  it("load the highlighter's extension only when highlighting is asked for", () => {
    highlightRuns = 0;
    const off = buildEditor(...codeBlocks({ highlighter: testHighlighter }), MarkdownExtension);
    importMarkdown(off, '```js\ncode\n```');
    expect(getPeerDependencyFromEditor<AnyLexicalExtension>(off, 'test/Highlight')).toBeUndefined();
    expect(highlightRuns).toBe(0);

    const on = buildEditor(
      ...codeBlocks({ highlighter: testHighlighter, highlight: true }),
      MarkdownExtension
    );
    importMarkdown(on, '```js\ncode\n```');
    expect(getPeerDependencyFromEditor<AnyLexicalExtension>(on, 'test/Highlight')).toBeDefined();
    expect(highlightRuns).toBeGreaterThan(0);
  });
});
