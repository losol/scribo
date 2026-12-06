// @vitest-environment jsdom
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { cleanup, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMarkdownEditorExtension } from '../extensions/markdownEditorExtension.js';
import { renderEditor } from '../testing/renderEditor.js';
import ToolbarPlugin from './ToolbarPlugin.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function titles(container: ParentNode): Array<string | null> {
  return [...container.querySelectorAll('.toolbar button[title]')].map((button) =>
    button.getAttribute('title')
  );
}

describe('toolbar shortcuts', () => {
  it('shows the Ctrl shortcuts outside Apple platforms', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const { container } = await renderEditor();

    expect(titles(container)).toEqual([
      'Undo (Ctrl+Z)',
      'Redo (Ctrl+Y)',
      'Bold (Ctrl+B)',
      'Italic (Ctrl+I)',
      'Insert link',
    ]);
    expect(screen.getByLabelText('Format text as bold. Shortcut: Ctrl+B')).toBeTruthy();
  });

  it('shows the Command shortcuts on Apple platforms', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const { container } = await renderEditor();

    expect(titles(container)).toEqual([
      'Undo (⌘Z)',
      'Redo (⇧⌘Z)',
      'Bold (⌘B)',
      'Italic (⌘I)',
      'Insert link',
    ]);
    expect(screen.getByLabelText('Format text as bold. Shortcut: ⌘B')).toBeTruthy();
    expect(screen.getByLabelText('Format text as italics. Shortcut: ⌘I')).toBeTruthy();
  });

  it('renders the Ctrl shortcuts on the server whatever the platform, for hydration to match', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');

    const html = renderToString(
      <LexicalExtensionComposer extension={createMarkdownEditorExtension()} contentEditable={null}>
        <ToolbarPlugin setIsLinkEditMode={() => {}} />
      </LexicalExtensionComposer>
    );

    expect(html).toContain('Bold (Ctrl+B)');
    expect(html).not.toContain('⌘');
  });
});
