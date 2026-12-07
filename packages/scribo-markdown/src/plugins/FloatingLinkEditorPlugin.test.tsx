// @vitest-environment jsdom
import { TOGGLE_LINK_COMMAND } from '@lexical/link';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { $getRoot, $getSelection, $isRangeSelection, UNDO_COMMAND } from 'lexical';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  outline,
  type RenderedEditor,
  renderEditor,
  select,
  typeText,
} from '../testing/renderEditor.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function click(element: Element) {
  await act(async () => {
    fireEvent.click(element);
  });
}

/** An editor with the caret in the link of "see [here](url) now". */
async function renderWithLink(url = 'https://example.com'): Promise<RenderedEditor> {
  const rendered = await renderEditor({ initialMarkdown: `see [here](${url}) now` });
  await select(rendered.editor, () => {
    $getRoot().getAllTextNodes()[1]?.select(1, 1);
  });
  return rendered;
}

async function editUrl(value: string) {
  await click(screen.getByRole('button', { name: 'Edit link' }));
  const input = screen.getByLabelText('Link URL') as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { value } });
  });
  return input;
}

describe('floating link editor', () => {
  it('has real buttons with names for editing and removing a link', async () => {
    await renderWithLink();

    const buttons = screen
      .getAllByRole('button')
      .filter((button) => button.closest('.link-editor'));
    expect(
      buttons.map((button) => [
        button.tagName,
        button.getAttribute('type'),
        button.className,
        button.getAttribute('aria-label'),
      ])
    ).toEqual([
      ['BUTTON', 'button', 'link-edit', 'Edit link'],
      ['BUTTON', 'button', 'link-trash', 'Remove link'],
    ]);
  });

  it('has real buttons with names for saving and cancelling an edit', async () => {
    await renderWithLink();
    await click(screen.getByRole('button', { name: 'Edit link' }));

    const buttons = screen
      .getAllByRole('button')
      .filter((button) => button.closest('.link-editor'));
    expect(buttons.map((button) => [button.tagName, button.className, button.title])).toEqual([
      ['BUTTON', 'link-cancel', 'Cancel'],
      ['BUTTON', 'link-confirm', 'Save link'],
    ]);
    expect((screen.getByLabelText('Link URL') as HTMLInputElement).value).toBe(
      'https://example.com'
    );
  });

  it('saves an edited URL', async () => {
    const rendered = await renderWithLink();
    await editUrl('https://losvik.example/kart');

    await click(screen.getByRole('button', { name: 'Save link' }));

    expect(rendered.markdown()).toBe('see [here](https://losvik.example/kart) now');
  });

  it('gives a bare www address its protocol', async () => {
    const rendered = await renderWithLink();
    await editUrl('www.example.com');

    await click(screen.getByRole('button', { name: 'Save link' }));

    expect(rendered.markdown()).toBe('see [here](https://www.example.com) now');
  });

  it.each(['https://', 'javascript:alert(1)', 'not a url', ''])(
    'does not save %j, and stays open with the field marked invalid',
    async (url) => {
      const rendered = await renderWithLink();
      const changes = rendered.changeCount();
      const input = await editUrl(url);

      await click(screen.getByRole('button', { name: 'Save link' }));

      expect(await rendered.exportMarkdown()).toBe('see [here](https://example.com) now');
      expect(rendered.changeCount()).toBe(changes + 1);
      expect(input.isConnected).toBe(true);
      expect(input.getAttribute('aria-invalid')).toBe('true');

      // Typing again clears the mark.
      await act(async () => {
        fireEvent.change(input, { target: { value: 'https://ok.example' } });
      });
      expect(input.getAttribute('aria-invalid')).toBeNull();
    }
  );

  it('removes the link', async () => {
    const rendered = await renderWithLink();

    await click(screen.getByRole('button', { name: 'Remove link' }));

    expect(rendered.markdown()).toBe('see here now');
  });

  it('shows a link with an unsafe URL as about:blank', async () => {
    const rendered = await renderWithLink('https://example.com');
    await rendered.update(() => {
      const link = $getRoot().getAllTextNodes()[1]?.getParent() as unknown as {
        setURL: (url: string) => void;
      };
      link.setURL('javascript:alert(1)');
    });

    const anchor = rendered.container.querySelector('.link-view a');
    expect(anchor?.textContent).toBe('javascript:alert(1)');
    expect(anchor?.getAttribute('href')).toBe('about:blank');
  });
});

describe('focus after the link editor', () => {
  it('returns to the editor when an edit is cancelled with the button', async () => {
    const rendered = await renderWithLink();
    await click(screen.getByRole('button', { name: 'Edit link' }));
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    await act(async () => {
      cancel.focus();
    });

    await click(cancel);

    expect(cancel.isConnected).toBe(false);
    expect(document.activeElement).toBe(rendered.editor.getRootElement());
    // The caret is still in the link.
    expect(
      rendered.editor.getEditorState().read(() => {
        const selection = $getSelection();
        return $isRangeSelection(selection) ? selection.anchor.getNode().getTextContent() : null;
      })
    ).toBe('here');
  });

  it('returns to the editor when an edit is cancelled with Escape', async () => {
    const rendered = await renderWithLink();
    const input = await editUrl('https://other.example');
    await act(async () => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Escape' });
    });

    expect(input.isConnected).toBe(false);
    expect(document.activeElement).toBe(rendered.editor.getRootElement());
  });

  it('returns to the editor when an edit is saved', async () => {
    const rendered = await renderWithLink();
    await editUrl('https://other.example');
    const save = screen.getByRole('button', { name: 'Save link' });
    await act(async () => {
      save.focus();
    });

    await click(save);

    expect(document.activeElement).toBe(rendered.editor.getRootElement());
  });
});

describe('opening a link with Ctrl or Command and a click', () => {
  async function modifierClick(url: string) {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const rendered = await renderWithLink();
    if (url !== 'https://example.com') {
      await rendered.update(() => {
        const link = $getRoot().getAllTextNodes()[1]?.getParent() as unknown as {
          setURL: (url: string) => void;
        };
        link.setURL(url);
      });
    }
    await act(async () => {
      fireEvent.click(rendered.container.querySelector('a.EditorTheme__link') as Element, {
        ctrlKey: true,
      });
    });
    return open;
  }

  it('opens a supported URL in a new tab, cut off from the editor page', async () => {
    const open = await modifierClick('https://example.com');

    expect(open).toHaveBeenCalledExactlyOnceWith(
      'https://example.com',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it.each(['javascript:alert(1)', 'data:text/html,hello', 'https://'])(
    'does not open %j',
    async (url) => {
      const open = await modifierClick(url);

      expect(open).not.toHaveBeenCalled();
    }
  );
});

describe('the link button in an auto-detected link', () => {
  it('unlinks it', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'x' });
    await select(rendered.editor);
    await typeText(rendered.editor, ' www.example.com ');
    expect(outline(rendered.editor)).toContain(
      '  autolink isUnlinked=false url="https://www.example.com"'
    );
    await select(rendered.editor, () => {
      $getRoot().getAllTextNodes()[1]?.select(3, 3);
    });

    await click(screen.getByLabelText('Insert link'));

    expect(outline(rendered.editor)).toContain(
      '  autolink isUnlinked=true url="https://www.example.com"'
    );
  });
});

describe('links and URL validation', () => {
  it.each(['https://', 'javascript:alert(1)', 'www.example.com'])(
    'does not make a link to %j through the link command',
    async (url) => {
      const rendered = await renderEditor({ initialMarkdown: 'hello world' });
      await select(rendered.editor, () => {
        $getRoot().getAllTextNodes()[0]?.select(0, 5);
      });

      await act(async () => {
        rendered.editor.dispatchCommand(TOGGLE_LINK_COMMAND, url);
      });

      expect(await rendered.exportMarkdown()).toBe('hello world');
    }
  );

  it('starts a link with Ctrl+K or Command+K, for the link editor to fill in', async () => {
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      const rendered = await renderEditor({ initialMarkdown: 'hello world' });
      await select(rendered.editor, () => {
        $getRoot().getAllTextNodes()[0]?.select(0, 5);
      });

      await act(async () => {
        fireEvent.keyDown(rendered.editor.getRootElement() as Element, {
          key: 'k',
          code: 'KeyK',
          ...modifier,
        });
      });

      expect(rendered.markdown()).toBe('[hello](https://) world');
      expect((screen.getByLabelText('Link URL') as HTMLInputElement).value).toBe('https://');
      rendered.unmount();
    }
  });
});

describe('history', () => {
  // With history registered twice, every edit is recorded twice and one undo
  // does not take it back.
  it('takes one undo to take back one edit', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'hello' });
    await select(rendered.editor);
    await typeText(rendered.editor, '!');
    expect(rendered.markdown()).toBe('hello!');

    await act(async () => {
      rendered.editor.dispatchCommand(UNDO_COMMAND, undefined);
    });

    expect(rendered.markdown()).toBe('hello');
    expect((screen.getByLabelText('Undo') as HTMLButtonElement).disabled).toBe(true);
  });
});
