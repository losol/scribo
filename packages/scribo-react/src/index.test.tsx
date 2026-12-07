// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BaseExtension, ToolbarExtension } from '@eventuras/scribo-core';
import {
  type CodeHighlighter,
  codeBlocks,
  SET_CODE_LANGUAGE_COMMAND,
} from '@eventuras/scribo-core/extensions/code';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import { exportMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type AnyLexicalExtensionArgument,
  defineExtension,
  type LexicalEditor,
} from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';
import { Placeholder, Toolbar, useCodeLanguage, useToolbar } from './index.js';

afterEach(cleanup);

// jsdom has no layout; Lexical asks for these when it scrolls to the selection.
if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}

const highlighter: CodeHighlighter = {
  name: 'test',
  languages: [
    ['js', 'JavaScript'],
    ['typescript', 'TypeScript'],
  ],
};

async function mount(dependencies: AnyLexicalExtensionArgument[], children: React.ReactNode) {
  let editor: LexicalEditor | undefined;
  const Capture = () => {
    editor = useLexicalComposerContext()[0];
    return null;
  };
  const extension = defineExtension({ name: '[test]', dependencies });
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

async function update(editor: LexicalEditor, fn: () => void) {
  await act(async () => {
    editor.update(fn, { discrete: true });
  });
}

async function setText(editor: LexicalEditor, text: string) {
  await act(async () => {
    editor.getRootElement()?.focus();
  });
  await update(editor, () => {
    const paragraph = $createParagraphNode().append($createTextNode(text));
    $getRoot().clear().append(paragraph);
    paragraph.select(0, 1);
  });
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

const BASE = [BaseExtension, HeadingExtension, ToolbarExtension, MarkdownExtension];

describe('the React toolbar', () => {
  it('renders one button per item, in groups', async () => {
    const { container } = await mount(BASE, <Toolbar />);

    const groups = [...container.querySelectorAll('.scribo-toolbar-group')].map((group) => [
      group.getAttribute('data-group'),
      [...group.querySelectorAll('button')].map((element) => element.textContent),
    ]);
    expect(groups).toEqual([
      ['history', ['Undo', 'Redo']],
      ['block', ['Normal', 'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4']],
      ['format', ['Bold', 'Italic', 'Strikethrough', 'Code']],
    ]);
  });

  it('runs an item on click and shows its state', async () => {
    const { editor } = await mount(BASE, <Toolbar />);
    expect(button('Undo').disabled).toBe(true);
    await setText(editor, 'hello');
    expect(button('Bold').getAttribute('aria-pressed')).toBe('false');
    expect(button('Normal').getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      fireEvent.click(button('Bold'));
    });
    await act(async () => {
      fireEvent.click(button('Heading 2'));
    });

    expect(exportMarkdown(editor)).toBe('## **hello**');
    expect(button('Bold').getAttribute('aria-pressed')).toBe('true');
    expect(button('Heading 2').getAttribute('aria-pressed')).toBe('true');
    expect(button('Normal').getAttribute('aria-pressed')).toBe('false');
    expect(button('Undo').disabled).toBe(false);
    // Undo has no "active" state, so it is not a toggle.
    expect(button('Undo').hasAttribute('aria-pressed')).toBe(false);
  });

  it('gives the items and their state to a custom renderer', async () => {
    const Custom = () => (
      <ul>
        {useToolbar().map(({ item, active, run }) => (
          <li key={item.id} data-active={active} onClick={run}>
            {item.icon}
          </li>
        ))}
      </ul>
    );
    const { editor, container } = await mount(BASE, <Custom />);
    await setText(editor, 'hello');

    await act(async () => {
      fireEvent.click(screen.getByText('italic'));
    });

    expect(exportMarkdown(editor)).toBe('*hello*');
    expect(container.querySelector('li[data-active="true"]')?.textContent).toBe('paragraph');
    expect(screen.getByText('italic').getAttribute('data-active')).toBe('true');
  });

  it('disables the buttons while the editor is read-only', async () => {
    const { editor } = await mount(BASE, <Toolbar />);
    await act(async () => {
      editor.setEditable(false);
    });

    expect(button('Bold').disabled).toBe(true);
  });
});

describe('the language picker', () => {
  const Picker = () => {
    const picker = useCodeLanguage();
    return <output>{picker ? `${picker.value}|${picker.label}` : 'none'}</output>;
  };

  async function inCodeBlock(
    dependencies: AnyLexicalExtensionArgument[],
    children: React.ReactNode
  ) {
    const mounted = await mount([...dependencies, ToolbarExtension, MarkdownExtension], children);
    await setText(mounted.editor, 'code');
    await act(async () => {
      fireEvent.click(button('Code Block'));
    });
    return mounted;
  }

  it('is there in a code block when a highlighter supplies languages', async () => {
    const { editor, container } = await inCodeBlock(
      codeBlocks({ highlighter }),
      <>
        <Toolbar />
        <Picker />
      </>
    );
    expect(container.querySelector('output')?.textContent).toBe('|');

    const select = screen.getByLabelText('Code language') as HTMLSelectElement;
    await act(async () => {
      fireEvent.change(select, { target: { value: 'typescript' } });
    });

    expect(exportMarkdown(editor)).toBe('```typescript\ncode\n```');
    expect(container.querySelector('output')?.textContent).toBe('typescript|TypeScript');

    // Outside the code block the picker goes away.
    await act(async () => {
      fireEvent.click(button('Normal'));
    });
    expect(container.querySelector('output')?.textContent).toBe('none');
    expect(screen.queryByLabelText('Code language')).toBeNull();
  });

  it('shows a language the highlighter does not list', async () => {
    const { editor } = await inCodeBlock(codeBlocks({ highlighter }), <Toolbar />);
    await update(editor, () => {
      editor.dispatchCommand(SET_CODE_LANGUAGE_COMMAND, 'cobol');
    });

    const select = screen.getByLabelText('Code language') as HTMLSelectElement;
    expect(select.value).toBe('cobol');
    expect(exportMarkdown(editor)).toBe('```cobol\ncode\n```');
  });

  it('is disabled while the editor is read-only', async () => {
    const { editor } = await inCodeBlock(codeBlocks({ highlighter }), <Toolbar />);
    await act(async () => {
      editor.setEditable(false);
    });

    const select = screen.getByLabelText('Code language') as HTMLSelectElement;
    expect(select.disabled).toBe(true);
  });

  it('is not there without a highlighter', async () => {
    const { container } = await inCodeBlock(
      codeBlocks(),
      <>
        <Toolbar />
        <Picker />
      </>
    );

    expect(container.querySelector('output')?.textContent).toBe('none');
    expect(screen.queryByLabelText('Code language')).toBeNull();
  });
});

describe('the placeholder', () => {
  it('shows while the editor is empty', async () => {
    const { editor, container } = await mount(BASE, <Placeholder>Write here</Placeholder>);
    expect(container.querySelector('.scribo-placeholder')?.textContent).toBe('Write here');

    await setText(editor, 'hello');
    expect(container.querySelector('.scribo-placeholder')).toBeNull();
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
    expect(manifest.peerDependencies['@lexical/react']).toBe(core.peerDependencies.lexical);
    for (const [name, range] of Object.entries(manifest.peerDependencies)) {
      if (isLexical(name)) expect(range, name).toBe(core.peerDependencies.lexical);
    }
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      if (isLexical(name)) expect(version, name).toBe(core.devDependencies.lexical);
    }
  });
});
