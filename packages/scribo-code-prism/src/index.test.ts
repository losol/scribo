// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BaseExtension, buildEditorFromExtensions, defineExtension } from '@eventuras/scribo-core';
import {
  $getSelectedCodeLanguage,
  type CodeBlocksOptions,
  codeBlocks,
} from '@eventuras/scribo-core/extensions/code';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { $isCodeHighlightNode } from '@lexical/code-core';
import { CODE_LANGUAGE_FRIENDLY_NAME_MAP } from '@lexical/code-prism';
import { $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import { getLanguageFriendlyName, normalizeCodeLanguage, prismHighlighter } from './index.js';

function build(options: CodeBlocksOptions) {
  return buildEditorFromExtensions(
    defineExtension({
      name: '[test]',
      dependencies: [BaseExtension, ...codeBlocks(options), MarkdownExtension],
    })
  );
}

/** The highlight type of every token in the document, null for plain text. */
function tokenTypes(editor: ReturnType<typeof build>): Array<string | null | undefined> {
  return editor.getEditorState().read(() =>
    $getRoot()
      .getAllTextNodes()
      .map((node) => ($isCodeHighlightNode(node) ? node.getHighlightType() : null))
  );
}

describe('the Prism highlighter', () => {
  it('lists the languages the toolbar of @eventuras/scribo 0.10 offered', () => {
    expect(prismHighlighter.languages).toEqual([
      ['c', 'C'],
      ['clike', 'C-like'],
      ['cpp', 'C++'],
      ['css', 'CSS'],
      ['go', 'Go'],
      ['html', 'HTML'],
      ['java', 'Java'],
      ['js', 'JavaScript'],
      ['markdown', 'Markdown'],
      ['objc', 'Objective-C'],
      ['plain', 'Plain Text'],
      ['powershell', 'PowerShell'],
      ['py', 'Python'],
      ['rust', 'Rust'],
      ['sql', 'SQL'],
      ['swift', 'Swift'],
      ['typescript', 'TypeScript'],
      ['xml', 'XML'],
    ]);
    // What the toolbar built itself until 0.10, from the same map.
    expect(prismHighlighter.languages).toEqual(Object.entries(CODE_LANGUAGE_FRIENDLY_NAME_MAP));
  });

  it('normalises aliases and names languages', () => {
    expect(prismHighlighter.normalizeLanguage?.('ts')).toBe('typescript');
    expect(normalizeCodeLanguage('javascript')).toBe('js');
    expect(normalizeCodeLanguage('cobol')).toBe('cobol');
    expect(getLanguageFriendlyName('ts')).toBe('TypeScript');
    // A language named like a member of Object.prototype is still a string.
    expect(normalizeCodeLanguage('constructor')).toBe('constructor');
  });

  it('serves the language picker without colouring the code', () => {
    const editor = build({ highlighter: prismHighlighter });
    importMarkdown(editor, '```ts\nconst a = 1;\n```');
    editor.update(() => $getRoot().selectEnd(), { discrete: true });

    expect(tokenTypes(editor)).toEqual([null]);
    expect(editor.getEditorState().read($getSelectedCodeLanguage, { editor })).toBe('typescript');
    expect(exportMarkdown(editor)).toBe('```ts\nconst a = 1;\n```');
  });

  it('colours the code when highlighting is asked for, without changing the Markdown', () => {
    const editor = build({ highlighter: prismHighlighter, highlight: true });
    importMarkdown(editor, '```ts\nconst a = 1;\n```');

    expect(tokenTypes(editor)).toContain('keyword');
    expect(tokenTypes(editor)).toContain('number');
    expect(exportMarkdown(editor)).toBe('```ts\nconst a = 1;\n```');
  });

  it('leaves a fence without a language without one when highlighting', () => {
    const editor = build({ highlighter: prismHighlighter, highlight: true });
    importMarkdown(editor, '```\nconst a = 1;\n```');

    expect(exportMarkdown(editor)).toBe('```\nconst a = 1;\n```');
  });
});

describe('the package', () => {
  const manifest = JSON.parse(
    readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')
  );

  it('asks the app for Lexical, in the range the core asks for', () => {
    const core = JSON.parse(
      readFileSync(join(import.meta.dirname, '..', '..', 'scribo-core', 'package.json'), 'utf8')
    );
    const isLexical = (name: string) => name === 'lexical' || name.startsWith('@lexical/');
    expect(Object.keys(manifest.dependencies).filter(isLexical)).toEqual([]);
    expect(manifest.peerDependencies['@lexical/code-prism']).toBe(core.peerDependencies.lexical);
    for (const [name, range] of Object.entries(manifest.peerDependencies)) {
      if (isLexical(name)) expect(range, name).toBe(core.peerDependencies.lexical);
    }
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      if (isLexical(name)) expect(version, name).toBe(core.devDependencies.lexical);
    }
  });
});
