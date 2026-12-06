// @vitest-environment jsdom

import { BaseExtension, ToolbarExtension } from '@eventuras/scribo-core';
import { LinksExtension } from '@eventuras/scribo-core/extensions/link';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { AutoLinkExtension, autoLinkUrlMatcher, LinkExtension } from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
  type AnyLexicalExtensionArgument,
  configExtension,
  defineExtension,
  type LexicalEditor,
} from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';
import { LinkEditor, sanitizeLinkUrl, Toolbar, useLinkEditor } from './index.js';

afterEach(cleanup);

// jsdom has no layout; Lexical asks for these when it scrolls to the selection.
if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}

const LINKS = [BaseExtension, LinksExtension, ToolbarExtension, MarkdownExtension];

async function mount(
  children: React.ReactNode,
  dependencies: AnyLexicalExtensionArgument[] = LINKS
) {
  let editor: LexicalEditor | undefined;
  const Capture = () => {
    editor = useLexicalComposerContext()[0];
    return null;
  };
  const extension = defineExtension({ name: '[test]', dependencies });
  render(
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      {children}
      <ContentEditable />
      <Capture />
    </LexicalExtensionComposer>
  );
  await act(async () => {});
  if (!editor) throw new Error('The editor was not captured');
  return editor;
}

async function update(editor: LexicalEditor, fn: () => void) {
  await act(async () => {
    editor.update(fn, { discrete: true });
  });
}

/** Sets the document to one paragraph of text, with the first word selected. */
async function setText(editor: LexicalEditor, text: string) {
  await act(async () => {
    editor.getRootElement()?.focus();
  });
  await update(editor, () => {
    const paragraph = $createParagraphNode().append($createTextNode(text));
    $getRoot().clear().append(paragraph);
    paragraph.getFirstChildOrThrow().select(0, text.indexOf(' '));
  });
}

/** Sets the document from Markdown, with the caret inside its first link. */
async function setLinked(editor: LexicalEditor, markdown: string) {
  await act(async () => {
    editor.getRootElement()?.focus();
  });
  await act(async () => {
    importMarkdown(editor, markdown);
  });
  await update(editor, () => {
    const link = $getRoot()
      .getAllTextNodes()
      .map((node) => node.getParent())
      .find((parent) => parent?.getType() === 'link');
    const text = $isElementNode(link) ? link.getFirstChild() : null;
    if (!$isTextNode(text)) throw new Error('The document has no link');
    text.select(1, 1);
  });
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

function field(name = 'Link address'): HTMLInputElement {
  return screen.getByLabelText(name) as HTMLInputElement;
}

async function type(value: string, name?: string) {
  await act(async () => {
    fireEvent.change(field(name), { target: { value } });
  });
}

async function submit(name?: string) {
  await act(async () => {
    fireEvent.keyDown(field(name), { key: 'Enter' });
  });
}

const UI = (
  <>
    <Toolbar />
    <LinkEditor />
  </>
);

describe('sanitizeLinkUrl', () => {
  it.each([
    ['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'],
    ['http://example.com', 'http://example.com'],
    ['HTTPS://Example.com', 'HTTPS://Example.com'],
    ['  https://example.com  ', 'https://example.com'],
    ['mailto:kari@example.com', 'mailto:kari@example.com'],
    ['tel:+4712345678', 'tel:+4712345678'],
    ['example.com/page', 'https://example.com/page'],
    ['example.com:8080/page', 'https://example.com:8080/page'],
    ['localhost:3000', 'https://localhost:3000'],
    ['kari@example.com', 'mailto:kari@example.com'],
  ])('allows %j', (input, expected) => {
    expect(sanitizeLinkUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'https://',
    'https:example.com',
    'https:/example.com',
    'mailto:',
    'tel:',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    'javascript:1',
    'javascript://example.com/%0aalert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/id',
    'sms:+4712345678',
    'ftp://example.com',
    '//example.com',
    '/relative',
    './relative',
    '#anchor',
    '?query',
    '\\\\example.com',
    'https://exa mple.com',
    'https://example.com/\u0085',
    'https://example.com/\u0080x',
    'https://example.com/\u009f',
    'word',
  ])('rejects %j', (input) => {
    expect(sanitizeLinkUrl(input)).toBeNull();
  });
});

describe('the link editor', () => {
  it('shows nothing while the selection is not in a link', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');

    expect(screen.queryByRole('group', { name: 'Link' })).toBeNull();
  });

  it('asks for the address when the toolbar item is used, and links on Enter', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');

    await click('Insert link');

    // Nothing is linked to a placeholder address in the meantime.
    expect(exportMarkdown(editor)).toBe('hello world');
    expect(field().value).toBe('');
    expect(document.activeElement).toBe(field());

    await type('https://example.com/');
    await submit();

    expect(exportMarkdown(editor)).toBe('[hello](https://example.com/) world');
    expect(screen.queryByLabelText('Link address')).toBeNull();
    expect(document.activeElement).toBe(editor.getRootElement());
  });

  it('completes an address typed without a scheme', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');
    await click('Insert link');

    await type('example.com');
    await submit();

    expect(exportMarkdown(editor)).toBe('[hello](https://example.com) world');
  });

  it('refuses an address that is not allowed, and says so', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');
    await click('Insert link');

    for (const address of ['javascript:alert(1)', 'data:text/html,hi', '/relative', '']) {
      await type(address);
      await submit();

      expect(exportMarkdown(editor)).toBe('hello world');
      expect(screen.getByRole('alert').textContent).toMatch(/web address/);
      expect(field().getAttribute('aria-invalid')).toBe('true');
      expect(field().getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    }

    // The message goes away once the address is changed.
    await type('https://example.com');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field().hasAttribute('aria-invalid')).toBe(false);
  });

  it('respects the validateUrl of the link extension', async () => {
    const editor = await mount(UI, [
      ...LINKS,
      configExtension(LinkExtension, {
        validateUrl: (url: string) => url.startsWith('https://losvik.example/'),
      }),
    ]);
    await setText(editor, 'hello world');
    await click('Insert link');

    await type('https://example.com');
    await submit();
    expect(exportMarkdown(editor)).toBe('hello world');
    expect(screen.getByRole('alert')).toBeTruthy();
    // The focus stays in the field, to correct the address.
    expect(document.activeElement).toBe(field());

    await type('https://losvik.example/a');
    await submit();
    expect(exportMarkdown(editor)).toBe('[hello](https://losvik.example/a) world');
  });

  it('never submits a form the editor is part of', async () => {
    let submitted = 0;
    const editor = await mount(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitted += 1;
        }}
      >
        {UI}
      </form>
    );
    await setText(editor, 'hello world');
    await click('Insert link');

    // Enter in a text field would submit the form around it.
    await type('javascript:alert(1)');
    let allowed = true;
    await act(async () => {
      allowed = fireEvent.keyDown(field(), { key: 'Enter' });
    });
    expect(allowed).toBe(false);
    await click('Save');
    expect(screen.getByRole('alert')).toBeTruthy();

    await type('https://example.com');
    await click('Save');
    expect(exportMarkdown(editor)).toBe('[hello](https://example.com) world');
    expect(submitted).toBe(0);
  });

  it('puts the focus back in the field when the save button refuses the address', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');
    await click('Insert link');
    await type('javascript:alert(1)');

    await act(async () => {
      screen.getByRole('button', { name: 'Save' }).focus();
    });
    await click('Save');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).toBe(field());
  });

  it('cancels on Escape and with the cancel button, changing nothing', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');

    await click('Insert link');
    await type('https://example.com');
    await act(async () => {
      fireEvent.keyDown(field(), { key: 'Escape' });
    });
    expect(screen.queryByLabelText('Link address')).toBeNull();
    expect(document.activeElement).toBe(editor.getRootElement());

    await click('Insert link');
    // A new attempt does not start from what was typed last time.
    expect(field().value).toBe('');
    await click('Cancel');
    expect(screen.queryByLabelText('Link address')).toBeNull();

    expect(exportMarkdown(editor)).toBe('hello world');
  });

  it('inserts the address as text when nothing is selected', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');
    await update(editor, () => {
      $getRoot().selectEnd();
    });

    await click('Insert link');
    await type('https://example.com');
    await submit();

    expect(exportMarkdown(editor)).toBe('hello world[https://example.com](https://example.com)');
  });

  it('shows the address of the selected link, to open, edit or remove', async () => {
    const editor = await mount(UI);
    await setLinked(editor, 'see [the site](https://example.com) now');

    const group = screen.getByRole('group', { name: 'Link' });
    const link = screen.getByRole('link', { name: 'Open link: https://example.com' });
    expect(group.contains(link)).toBe(true);
    expect(link.getAttribute('href')).toBe('https://example.com');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    // Showing it takes no focus from the text.
    expect(document.activeElement).toBe(editor.getRootElement());

    await click('Edit link');
    expect(field().value).toBe('https://example.com');
    expect(document.activeElement).toBe(field());
    await type('mailto:kari@example.com');
    await submit();
    expect(exportMarkdown(editor)).toBe('see [the site](mailto:kari@example.com) now');

    await click('Remove link');
    expect(exportMarkdown(editor)).toBe('see the site now');
    expect(screen.queryByRole('group', { name: 'Link' })).toBeNull();
  });

  it('edits the selected link from the toolbar item instead of removing it', async () => {
    const editor = await mount(UI);
    await setLinked(editor, 'see [the site](https://example.com) now');

    await click('Insert link');

    expect(field().value).toBe('https://example.com');
    expect(exportMarkdown(editor)).toBe('see [the site](https://example.com) now');
  });

  /** Selects the text before the first link, ending where the link's text begins. */
  async function selectUpToLink(editor: LexicalEditor) {
    await update(editor, () => {
      const texts = $getRoot().getAllTextNodes();
      const first = texts[0];
      const linked = texts.find((node) => node.getParent()?.getType() === 'link');
      if (!first || !linked || first === linked) throw new Error('Unexpected document');
      const selection = first.select(0, 0);
      selection.focus.set(linked.getKey(), 0, 'text');
    });
  }

  function hrefs(editor: LexicalEditor): Array<[string | null, string | null]> {
    return [...(editor.getRootElement()?.querySelectorAll('a') ?? [])].map((anchor) => [
      anchor.textContent,
      anchor.getAttribute('href'),
    ]);
  }

  it('does not take the address of a link the selection only touches', async () => {
    const editor = await mount(UI);
    await setLinked(editor, 'see [the site](https://example.com) now');
    await selectUpToLink(editor);

    expect(screen.queryByRole('group', { name: 'Link' })).toBeNull();

    await click('Insert link');
    expect(field().value).toBe('');
    await type('https://losvik.example/a');
    await submit();

    expect(hrefs(editor)).toEqual([
      ['see ', 'https://losvik.example/a'],
      ['the site', 'https://example.com'],
    ]);
  });

  it('does not remove a link the selection only touches', async () => {
    const Custom = () => {
      const link = useLinkEditor();
      return (
        <button type="button" onClick={link.remove}>
          remove
        </button>
      );
    };
    const editor = await mount(<Custom />);
    await setLinked(editor, 'see [the site](https://example.com) now');
    await selectUpToLink(editor);

    await click('remove');

    expect(hrefs(editor)).toEqual([['the site', 'https://example.com']]);
  });

  it('never makes a stored unsafe address clickable', async () => {
    const editor = await mount(UI);
    await setLinked(editor, 'see [the site](javascript:alert(1)) now');

    const group = screen.getByRole('group', { name: 'Link' });
    expect(group.textContent).toContain('javascript:alert(1)');
    expect(group.querySelector('a')).toBeNull();
  });

  it('only shows the address while the editor is read-only', async () => {
    const editor = await mount(UI);
    await setLinked(editor, 'see [the site](https://example.com) now');
    await click('Edit link');
    await act(async () => {
      editor.setEditable(false);
    });

    expect(screen.queryByLabelText('Link address')).toBeNull();
    expect(screen.getByRole('link', { name: /^Open link/ }).getAttribute('href')).toBe(
      'https://example.com'
    );
    expect(screen.queryByRole('button', { name: 'Edit link' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove link' })).toBeNull();
  });

  it('stops editing when the focus goes back to the text', async () => {
    const editor = await mount(UI);
    await setText(editor, 'hello world');
    await click('Insert link');

    await act(async () => {
      editor.getRootElement()?.focus();
    });

    expect(screen.queryByLabelText('Link address')).toBeNull();
  });

  it('takes translated labels, keeping the English ones that are left out', async () => {
    const editor = await mount(
      <>
        <Toolbar />
        <LinkEditor
          labels={{
            title: 'Lenke',
            url: 'Adresse',
            save: 'Lagre',
            edit: 'Endre lenke',
            remove: 'Fjern lenke',
            open: 'Åpne lenke',
            invalid: 'Ugyldig adresse',
          }}
        />
      </>
    );
    await setLinked(editor, 'see [the site](https://example.com) now');

    expect(screen.getByRole('group', { name: 'Lenke' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Åpne lenke: https://example.com' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fjern lenke' })).toBeTruthy();

    await click('Endre lenke');
    expect(screen.getByRole('group', { name: 'Lenke' }).getAttribute('data-mode')).toBe('edit');
    expect(screen.getByRole('button', { name: 'Lagre' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    await type('javascript:alert(1)', 'Adresse');
    await submit('Adresse');
    expect(screen.getByRole('alert').textContent).toBe('Ugyldig adresse');
  });

  it('gives the link and its actions to a custom renderer', async () => {
    const Custom = () => {
      const link = useLinkEditor();
      return (
        <output>
          {link.url ?? 'none'}
          <button type="button" onClick={() => link.save('javascript:alert(1)')}>
            bad
          </button>
          <button type="button" onClick={() => link.save('tel:+4712345678')}>
            good
          </button>
        </output>
      );
    };
    const editor = await mount(<Custom />);
    await setText(editor, 'hello world');
    expect(document.querySelector('output')?.textContent).toContain('none');

    await click('bad');
    expect(exportMarkdown(editor)).toBe('hello world');
    await click('good');
    expect(exportMarkdown(editor)).toBe('[hello](tel:+4712345678) world');
    expect(document.querySelector('output')?.textContent).toContain('tel:+4712345678');
  });
});

describe('the link editor with automatic links', () => {
  const AUTO = [...LINKS, configExtension(AutoLinkExtension, { matchers: [autoLinkUrlMatcher] })];

  /** One paragraph where typing made the address a link, with the caret inside it. */
  async function setAutoLinked(editor: LexicalEditor) {
    await setText(editor, 'see https://example.com now');
    await update(editor, () => {
      const text = $getRoot()
        .getAllTextNodes()
        .find((node) => node.getParent()?.getType() === 'autolink');
      if (!text) throw new Error('The document has no automatic link');
      text.select(3, 3);
    });
  }

  function linkTypes(editor: LexicalEditor): string[] {
    return editor.getEditorState().read(() =>
      $getRoot()
        .getAllTextNodes()
        .map((node) => node.getParentOrThrow().getType())
        .filter((type) => type !== 'paragraph')
    );
  }

  it('shows an automatic link, and is gone once it is removed', async () => {
    const editor = await mount(UI, AUTO);
    await setAutoLinked(editor);
    expect(screen.getByRole('link', { name: 'Open link: https://example.com' })).toBeTruthy();

    await click('Remove link');

    expect(editor.getRootElement()?.querySelector('a')).toBeNull();
    // What is left is no link, so there is nothing to remove a second time.
    expect(screen.queryByRole('group', { name: 'Link' })).toBeNull();
  });

  it('links the text of a removed automatic link again', async () => {
    const editor = await mount(UI, AUTO);
    await setAutoLinked(editor);
    await click('Remove link');
    expect(editor.getRootElement()?.querySelector('a')).toBeNull();

    await click('Insert link');
    expect(field().value).toBe('');
    await type('https://losvik.example/a');
    await submit();

    expect(linkTypes(editor)).toEqual(['link']);
    expect(editor.getRootElement()?.querySelector('a')?.getAttribute('href')).toBe(
      'https://losvik.example/a'
    );
    expect(exportMarkdown(editor)).toBe('see [https://example.com](https://losvik.example/a) now');
    expect(screen.getByRole('link', { name: 'Open link: https://losvik.example/a' })).toBeTruthy();
  });

  it('links a selection that runs out of a removed automatic link', async () => {
    const editor = await mount(UI, AUTO);
    await setAutoLinked(editor);
    await click('Remove link');
    await update(editor, () => {
      const texts = $getRoot().getAllTextNodes();
      const inside = texts.find((node) => node.getParent()?.getType() === 'autolink');
      const after = texts.at(-1);
      if (!inside || !after || inside === after) throw new Error('Unexpected document');
      const selection = inside.select(8, 8);
      selection.focus.set(after.getKey(), 4, 'text');
    });

    await click('Insert link');
    await type('https://losvik.example/a');
    await submit();

    // Nothing of what was selected is left in a switched-off automatic link.
    expect(linkTypes(editor)).not.toContain('autolink');
    const root = editor.getRootElement();
    const anchors = [...(root?.querySelectorAll('a') ?? [])];
    expect(anchors.map((anchor) => anchor.getAttribute('href'))).toEqual(
      anchors.map(() => 'https://losvik.example/a')
    );
    expect(anchors.map((anchor) => anchor.textContent).join('')).toContain('example.com now');
  });

  it('does not bring back a removed automatic link next to the selection', async () => {
    const editor = await mount(UI, AUTO);
    await setAutoLinked(editor);
    await click('Remove link');
    await update(editor, () => {
      const texts = $getRoot().getAllTextNodes();
      const first = texts[0];
      const inside = texts.find((node) => node.getParent()?.getType() === 'autolink');
      if (!first || !inside) throw new Error('Unexpected document');
      // "see", ending right where the removed link begins.
      const selection = first.select(0, 3);
      selection.focus.set(inside.getKey(), 0, 'text');
    });

    await click('Insert link');
    await type('https://losvik.example/a');
    await submit();

    expect(linkTypes(editor)).toContain('autolink');
    expect(editor.getRootElement()?.querySelectorAll('a').length).toBe(1);
  });

  it('leaves an automatic link alone when its new address is refused', async () => {
    const editor = await mount(UI, [
      ...AUTO,
      configExtension(LinkExtension, {
        validateUrl: (url: string) => url.startsWith('https://example.com'),
      }),
    ]);
    await setAutoLinked(editor);
    await click('Edit link');

    await type('https://elsewhere.example');
    await submit();

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(linkTypes(editor)).toEqual(['autolink']);

    await type('https://example.com/page');
    await submit();
    expect(linkTypes(editor)).toEqual(['link']);
    expect(exportMarkdown(editor)).toBe('see [https://example.com](https://example.com/page) now');
  });
});
