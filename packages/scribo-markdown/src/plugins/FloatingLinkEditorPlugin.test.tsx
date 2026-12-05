// @vitest-environment jsdom
import { TOGGLE_LINK_COMMAND } from '@lexical/link';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { $getRoot, UNDO_COMMAND } from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';
import { type RenderedEditor, renderEditor, select, typeText } from '../testing/renderEditor';

afterEach(cleanup);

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
