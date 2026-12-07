// @vitest-environment jsdom
import type { ElementTransformer } from '@lexical/markdown';
import { $createHorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { $createRangeSelection, $getRoot, $setSelection } from 'lexical';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calloutPlugin } from './nodes/callout/index.js';
import { schedulePlugin } from './nodes/schedule/index.js';
import { outline, pressEnter, renderEditor, select, typeText } from './testing/renderEditor.js';
import type { ScriboPlugin } from './types.js';

/**
 * Tests for `MarkdownEditor` beyond loading Markdown: its props, the DOM it
 * renders, typing with Markdown shortcuts, the toolbar and the editing UI of
 * the callout and schedule plugins. Like the golden tests they record what the
 * editor did when they were written (0.10.7); oddities are marked
 * `// current behaviour:`.
 */

afterEach(cleanup);

async function click(element: Element) {
  await act(async () => {
    fireEvent.click(element);
  });
}

async function chooseBlockType(name: string) {
  await click(screen.getByLabelText('Formatting options for text style'));
  await click(screen.getByText(name, { selector: '.dropdown .text' }));
}

/** Tag and classes of every element inside `root`, in document order. */
function elements(root: Element): string[] {
  return [...root.querySelectorAll('*')].map((element) =>
    [element.tagName.toLowerCase(), ...element.classList].join('.')
  );
}

function toolbarLabels(container: HTMLElement): Array<string | null> {
  return [...container.querySelectorAll('.toolbar button')].map((button) =>
    button.getAttribute('aria-label')
  );
}

const plugins = [schedulePlugin, calloutPlugin];

describe('MarkdownEditor onChange', () => {
  it('is not called for the initial Markdown', async () => {
    const rendered = await renderEditor({ initialMarkdown: '# Title\n\nText' });

    expect(rendered.changeCount()).toBe(0);
  });

  it('reports the Markdown and the plain text after an edit', async () => {
    const rendered = await renderEditor({ initialMarkdown: '# Title\n\nSome **bold** text' });
    await select(rendered.editor);
    await typeText(rendered.editor, '!');

    expect(rendered.markdown()).toBe('# Title\n\nSome **bold** text!');
    expect(rendered.plainText()).toBe('Title\n\nSome bold text!');
  });

  it('starts empty without initial Markdown', async () => {
    const rendered = await renderEditor();

    expect(outline(rendered.editor)).toEqual(['paragraph']);
    expect(await rendered.exportMarkdown()).toBe('');
    expect(rendered.plainText()).toBe('');
  });

  it('falls back to plain text when a transformer throws on load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing: ElementTransformer = {
      type: 'element',
      dependencies: [],
      regExp: /^!!\s/,
      export: () => null,
      replace: () => {
        throw new Error('transformer bug');
      },
    };
    const failingPlugin: ScriboPlugin = { name: 'failing', transformers: [failing] };

    const rendered = await renderEditor({
      initialMarkdown: '# Title\n\n!! boom',
      plugins: [failingPlugin],
    });

    // current behaviour: the whole document becomes one paragraph of literal
    // text, and the export escapes nothing but what the text transformers do.
    expect(outline(rendered.editor)).toEqual(['paragraph', '  text "# Title\\n\\n!! boom"']);
    expect(await rendered.exportMarkdown()).toBe('# Title\n\n!! boom');
    expect(consoleError).toHaveBeenCalledWith(
      'Scribo: markdown parse failed, falling back to plain text',
      expect.any(Error)
    );
    consoleError.mockRestore();
  });

  it('exports nothing for a horizontal rule node', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'Above\n\nBelow' });
    await rendered.update(() => {
      $getRoot().getFirstChildOrThrow().insertAfter($createHorizontalRuleNode());
    });

    // current behaviour: the node is registered and can arrive by paste, but
    // no Markdown transformer handles it. It is exported as an empty block,
    // which leaves extra blank lines where the rule was.
    expect(outline(rendered.editor)).toEqual([
      'paragraph',
      '  text "Above"',
      'horizontalrule',
      'paragraph',
      '  text "Below"',
    ]);
    expect(rendered.markdown()).toBe('Above\n\n\n\n\nBelow');
  });
});

describe('MarkdownEditor rendering', () => {
  it('passes className, id, data-testid and placeholder to the DOM', async () => {
    const { container } = await renderEditor({
      className: 'my-editor',
      id: 'description',
      'data-testid': 'description-editor',
      placeholder: 'Write here…',
    });

    const wrapper = container.firstElementChild;
    expect(wrapper?.className).toBe('my-editor');
    const shell = wrapper?.firstElementChild;
    expect(shell?.className).toBe('editor-shell');
    expect(shell?.id).toBe('description');
    expect(shell?.getAttribute('data-testid')).toBe('description-editor');
    // current behaviour: the "-editable" id is on the div around the
    // contenteditable element, not on the element itself.
    expect(container.querySelector('#description-editable')?.className).toBe('editor');
    expect(container.querySelector('.Placeholder__root')?.textContent).toBe('Write here…');
  });

  it('hides the placeholder when there is content', async () => {
    const { container } = await renderEditor({ initialMarkdown: 'Text', placeholder: 'Write…' });

    expect(container.querySelector('.Placeholder__root')).toBeNull();
  });

  it('calls onBlur when focus leaves the editor', async () => {
    const onBlur = vi.fn();
    const { container } = await renderEditor({ onBlur });

    fireEvent.blur(container.querySelector('[contenteditable="true"]') as Element);

    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('renders the shell with the class names consumers style', async () => {
    const { container } = await renderEditor({ initialMarkdown: 'Text' });
    const editable = container.querySelector('[contenteditable="true"]') as Element;

    expect(editable.className).toBe('ContentEditable__root');
    expect(editable.getAttribute('role')).toBe('textbox');
    expect(elements(container).filter((element) => element.startsWith('div'))).toEqual([
      'div',
      'div.editor-shell',
      'div.toolbar',
      'div.divider',
      'div.divider',
      'div.editor-container.rich-text',
      'div.editor-scroller',
      'div.editor',
      'div.ContentEditable__root',
      'div.link-editor',
    ]);
  });

  it('renders the content with the theme class names', async () => {
    const { container } = await renderEditor({
      initialMarkdown: [
        '# One',
        '## Two',
        '### Three',
        '#### Four',
        'A **bold**, *italic*, ~~struck~~, `code` and [link](https://example.com)',
        '- bullet\n    - nested',
        '1. number',
        '> quote',
        '```js\ncode\n```',
        '> [!TIP]\n> tip',
        '- **09:00** Talk | Speaker',
      ].join('\n\n'),
      plugins,
    });
    const editable = container.querySelector('[contenteditable="true"]') as Element;

    // The bare "span" elements are unformatted text. The trailing "img" is
    // Lexical's boundary marker after a decorator node at the end.
    expect(elements(editable)).toEqual([
      'h1.EditorTheme__h1',
      'span',
      'h2.EditorTheme__h2',
      'span',
      'h3.EditorTheme__h3',
      'span',
      'h4.EditorTheme__h4',
      'span',
      'p.EditorTheme__paragraph',
      'span',
      'strong.EditorTheme__textBold',
      'span',
      'em.EditorTheme__textItalic',
      'span',
      'span.EditorTheme__textStrikethrough',
      'span',
      'code',
      'span.EditorTheme__textCode',
      'span',
      'a.EditorTheme__link',
      'span',
      'ul.EditorTheme__ul',
      'li.EditorTheme__listItem',
      'span',
      'li.EditorTheme__listItem.EditorTheme__nestedListItem',
      'ul.EditorTheme__ul',
      'li.EditorTheme__listItem',
      'span',
      'ol.EditorTheme__ol1',
      'li.EditorTheme__listItem',
      'span',
      'blockquote.EditorTheme__quote',
      'span',
      'code.EditorTheme__code',
      'span',
      'div.callout-editor.callout-editor--tip',
      'div.callout-toolbar',
      'span.callout-toolbar-icon',
      'select.callout-toolbar-type',
      'option',
      'option',
      'option',
      'option',
      'option',
      'button.callout-toolbar-remove',
      'p.EditorTheme__paragraph',
      'span',
      'div.schedule-item',
      'div.schedule-item-wrapper',
      'div.schedule-item-editor',
      'button.schedule-item-drag',
      'input.schedule-item-time',
      'input.schedule-item-title',
      'input.schedule-item-speaker',
      'input.schedule-item-description',
      'button.schedule-item-remove',
      'button.schedule-item-add',
      'img',
    ]);
  });
});

describe('MarkdownEditor Markdown shortcuts while typing', () => {
  it.each([
    {
      typed: '# Title',
      nodes: ['heading tag="h1"', '  text "Title"'],
      markdown: '# Title',
      afterEnter: '# Title\n\nnext',
    },
    {
      typed: '## Title',
      nodes: ['heading tag="h2"', '  text "Title"'],
      markdown: '## Title',
      afterEnter: '## Title\n\nnext',
    },
    {
      typed: '- item',
      nodes: ['list listType="bullet" start=1 tag="ul"', '  listitem value=1', '    text "item"'],
      markdown: '- item',
      afterEnter: '- item\n- next',
    },
    {
      typed: '* item',
      nodes: [
        'list $={"mdListMarker":"*"} listType="bullet" start=1 tag="ul"',
        '  listitem value=1',
        '    text "item"',
      ],
      markdown: '* item',
      afterEnter: '* item\n* next',
    },
    {
      typed: '1. item',
      nodes: ['list listType="number" start=1 tag="ol"', '  listitem value=1', '    text "item"'],
      markdown: '1. item',
      afterEnter: '1. item\n2. next',
    },
    {
      typed: '> quote',
      nodes: ['quote', '  text "quote"'],
      markdown: '> quote',
      afterEnter: '> quote\n\nnext',
    },
    // current behaviour: Enter stays inside the code block.
    {
      typed: '```js code',
      nodes: ['code language="js"', '  text "code"'],
      markdown: '```js\ncode\n```',
      afterEnter: '```js\ncode\nnext\n```',
    },
    // current behaviour: there is no horizontal rule shortcut.
    {
      typed: '--- ',
      nodes: ['paragraph', '  text "--- "'],
      markdown: '--- ',
      afterEnter: '--- \n\nnext',
    },
    // current behaviour: task list brackets are plain text, and the `]` is
    // escaped on export so they read back as text.
    {
      typed: '- [ ] todo',
      nodes: [
        'list listType="bullet" start=1 tag="ul"',
        '  listitem value=1',
        '    text "[ ] todo"',
      ],
      markdown: '- [ &#93; todo',
      afterEnter: '- [ &#93; todo\n- next',
    },
    {
      typed: '[a](https://b.no) x',
      nodes: ['paragraph', '  link url="https://b.no"', '    text "a"', '  text " x"'],
      markdown: '[a](https://b.no) x',
      afterEnter: '[a](https://b.no) x\n\nnext',
    },
    // current behaviour: a callout cannot be started by typing; the line
    // becomes an ordinary quote.
    {
      typed: '> [!NOTE] ',
      nodes: ['quote', '  text "[!NOTE] "'],
      markdown: '> [!NOTE] ',
      afterEnter: '> [!NOTE] \n\nnext',
    },
    // The URL becomes an autolink node.
    {
      typed: 'see https://example.com now',
      nodes: [
        'paragraph',
        '  text "see "',
        '  autolink isUnlinked=false url="https://example.com"',
        '    text "https://example.com"',
        '  text " now"',
      ],
      markdown: 'see https://example.com now',
      afterEnter: 'see https://example.com now\n\nnext',
    },
  ])('typing "$typed"', async ({ typed, markdown, nodes, afterEnter }) => {
    const rendered = await renderEditor({ plugins });
    await select(rendered.editor);

    await typeText(rendered.editor, typed);
    expect(rendered.markdown()).toBe(markdown);
    expect(outline(rendered.editor)).toEqual(nodes);

    await pressEnter(rendered.editor);
    await typeText(rendered.editor, 'next');
    expect(rendered.markdown()).toBe(afterEnter);
  });

  it('leaves a list on Enter in an empty item', async () => {
    const rendered = await renderEditor();
    await select(rendered.editor);

    await typeText(rendered.editor, '- one');
    await pressEnter(rendered.editor);
    await pressEnter(rendered.editor);
    await typeText(rendered.editor, 'after');

    expect(rendered.markdown()).toBe('- one\n\nafter');
  });

  it('turns a typed URL into an autolink', async () => {
    const rendered = await renderEditor();
    await select(rendered.editor);
    await typeText(rendered.editor, 'see www.example.com now');

    expect(outline(rendered.editor)).toEqual([
      'paragraph',
      '  text "see "',
      '  autolink isUnlinked=false url="https://www.example.com"',
      '    text "www.example.com"',
      '  text " now"',
    ]);
  });
});

describe('MarkdownEditor toolbar', () => {
  it('lists the buttons, with plugin buttons last in plugin order', async () => {
    const { container } = await renderEditor({ plugins });

    expect(toolbarLabels(container)).toEqual([
      'Undo',
      'Redo',
      'Formatting options for text style',
      'Format text as bold. Shortcut: Ctrl+B',
      'Format text as italics. Shortcut: Ctrl+I',
      'Insert link',
      'Schedule Item',
      'Callout',
    ]);
  });

  it.each([
    ['Heading 1', '# hello'],
    ['Heading 2', '## hello'],
    ['Heading 3', '### hello'],
    ['Heading 4', '#### hello'],
    ['Quote', '> hello'],
    ['Code Block', '```\nhello\n```'],
  ])('turns a paragraph into %s and back', async (name, markdown) => {
    const rendered = await renderEditor({ initialMarkdown: 'hello' });
    await select(rendered.editor);

    await chooseBlockType(name);
    expect(rendered.markdown()).toBe(markdown);
    expect(rendered.container.querySelector('.block-controls')?.textContent).toBe(name);

    await chooseBlockType('Normal');
    expect(rendered.markdown()).toBe('hello');
  });

  it.each([
    ['Bullet List', 'Bulleted List', '- hello\n- world'],
    ['Numbered List', 'Numbered List', '1. hello\n2. world'],
  ])('turns paragraphs into a %s and back', async (name, buttonLabel, markdown) => {
    const rendered = await renderEditor({ initialMarkdown: 'hello\n\nworld' });
    await select(rendered.editor, () => {
      // From inside the first paragraph to inside the second.
      const [first, second] = $getRoot().getAllTextNodes();
      const selection = $createRangeSelection();
      selection.anchor.set(first?.getKey() ?? '', 1, 'text');
      selection.focus.set(second?.getKey() ?? '', 1, 'text');
      $setSelection(selection);
    });

    await chooseBlockType(name);
    expect(rendered.markdown()).toBe(markdown);
    expect(rendered.container.querySelector('.block-controls')?.textContent).toBe(buttonLabel);

    // Choosing the active list type again removes the list.
    await chooseBlockType(name);
    expect(rendered.markdown()).toBe('hello\n\nworld');
  });

  it('switches between the list types', async () => {
    const rendered = await renderEditor({ initialMarkdown: '- one\n- two' });
    await select(rendered.editor);

    await chooseBlockType('Numbered List');
    expect(rendered.markdown()).toBe('1. one\n2. two');

    await chooseBlockType('Bullet List');
    expect(rendered.markdown()).toBe('- one\n- two');

    await chooseBlockType('Normal');
    expect(rendered.markdown()).toBe('- one\n\ntwo');
  });

  it('swaps the text format buttons for a language picker in a code block', async () => {
    const rendered = await renderEditor({ initialMarkdown: '```\ncode\n```' });
    await select(rendered.editor);

    expect(toolbarLabels(rendered.container)).toEqual([
      'Undo',
      'Redo',
      'Formatting options for text style',
      'Select language',
    ]);

    await click(screen.getByLabelText('Select language'));
    await click(screen.getByText('TypeScript', { selector: '.dropdown .text' }));
    expect(rendered.markdown()).toBe('```typescript\ncode\n```');
  });

  it('formats the selection as bold, italic and a link', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'hello world' });
    await select(rendered.editor, () => {
      $getRoot().getAllTextNodes()[0]?.select(0, 5);
    });

    await click(screen.getByLabelText('Format text as bold. Shortcut: Ctrl+B'));
    expect(rendered.markdown()).toBe('**hello** world');

    await click(screen.getByLabelText('Format text as italics. Shortcut: Ctrl+I'));
    expect(rendered.markdown()).toBe('***hello*** world');

    await click(screen.getByLabelText('Format text as bold. Shortcut: Ctrl+B'));
    expect(rendered.markdown()).toBe('*hello* world');

    // current behaviour: the link button inserts a link to "https://", for the
    // floating link editor to fill in.
    await click(screen.getByLabelText('Insert link'));
    expect(rendered.markdown()).toBe('[*hello*](https://) world');

    await click(screen.getByLabelText('Insert link'));
    expect(rendered.markdown()).toBe('*hello* world');
  });

  it('undoes and redoes', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'hello' });
    const undo = screen.getByLabelText('Undo') as HTMLButtonElement;
    const redo = screen.getByLabelText('Redo') as HTMLButtonElement;
    expect(undo.disabled).toBe(true);
    expect(redo.disabled).toBe(true);

    await select(rendered.editor);
    await chooseBlockType('Heading 1');
    expect(rendered.markdown()).toBe('# hello');
    expect(undo.disabled).toBe(false);

    await click(undo);
    expect(rendered.markdown()).toBe('hello');
    expect(redo.disabled).toBe(false);

    await click(redo);
    expect(rendered.markdown()).toBe('# hello');
  });
});

describe('callout plugin editing', () => {
  it('inserts an empty note after the current block from the toolbar', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'First\n\nLast', plugins });
    await select(rendered.editor, () => {
      $getRoot().getFirstChildOrThrow().selectEnd();
    });

    await click(screen.getByLabelText('Callout'));
    expect(rendered.markdown()).toBe('First\n\n> [!NOTE]\n> \n\nLast');

    await typeText(rendered.editor, 'Remember');
    expect(rendered.markdown()).toBe('First\n\n> [!NOTE]\n> Remember\n\nLast');
  });

  it('changes the type through the select in the callout', async () => {
    const rendered = await renderEditor({ initialMarkdown: '> [!NOTE]\n> Text', plugins });
    const select = screen.getByLabelText('Callout type') as HTMLSelectElement;
    expect(select.value).toBe('NOTE');
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Note',
      'Tip',
      'Important',
      'Warning',
      'Caution',
    ]);

    await act(async () => {
      fireEvent.change(select, { target: { value: 'WARNING' } });
    });

    expect(rendered.markdown()).toBe('> [!WARNING]\n> Text');
    expect(rendered.container.querySelector('.callout-editor')?.className).toBe(
      'callout-editor callout-editor--warning'
    );
  });

  it('unwraps the content when the callout is removed', async () => {
    const rendered = await renderEditor({ initialMarkdown: '> [!TIP]\n> Keep **this**', plugins });

    await click(screen.getByLabelText('Remove callout'));

    expect(rendered.markdown()).toBe('Keep **this**');
  });

  it('keeps Enter inside the callout', async () => {
    const rendered = await renderEditor({ initialMarkdown: '> [!NOTE]\n> One', plugins });
    await select(rendered.editor);

    await pressEnter(rendered.editor);
    await typeText(rendered.editor, 'Two');
    // current behaviour: LOSSY. Enter starts a second paragraph inside the
    // callout, and the export runs the paragraphs together.
    expect(outline(rendered.editor)).toEqual([
      'callout calloutType="NOTE"',
      '  paragraph',
      '    text "One"',
      '  paragraph',
      '    text "Two"',
    ]);
    expect(rendered.markdown()).toBe('> [!NOTE]\n> OneTwo');

    // current behaviour: Enter on an empty line does not leave the callout
    // either; every Enter adds another paragraph inside it.
    await pressEnter(rendered.editor);
    await pressEnter(rendered.editor);
    await typeText(rendered.editor, 'Three');
    expect(outline(rendered.editor)).toEqual([
      'callout calloutType="NOTE"',
      '  paragraph',
      '    text "One"',
      '  paragraph',
      '    text "Two"',
      '  paragraph',
      '  paragraph',
      '    text "Three"',
    ]);
    expect(rendered.markdown()).toBe('> [!NOTE]\n> OneTwoThree');
  });
});

describe('schedule plugin editing', () => {
  it('shows the fields of a schedule item as inputs', async () => {
    await renderEditor({
      initialMarkdown: '- **09:00-10:00** Opening | Leo Losen | Main hall',
      plugins,
    });
    const item = screen.getByRole('group', { name: 'Schedule item' });

    expect(
      [...item.querySelectorAll('input')].map((input) => [input.className, input.value])
    ).toEqual([
      ['schedule-item-time', '09:00-10:00'],
      ['schedule-item-title', 'Opening'],
      ['schedule-item-speaker', 'Leo Losen'],
      ['schedule-item-description', 'Main hall'],
    ]);
  });

  it('inserts an empty item from the toolbar and exports what is filled in', async () => {
    const rendered = await renderEditor({ initialMarkdown: 'Programme', plugins });
    await select(rendered.editor);

    await click(screen.getByLabelText('Schedule Item'));
    // current behaviour: an empty item is exported with empty bold markers.
    expect(rendered.markdown()).toBe('Programme\n\n- **** ');

    const change = async (placeholder: string, value: string) => {
      await act(async () => {
        fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
      });
    };
    await change('09:00–10:00', '09:00 ');
    await change('Title', 'Opening');
    expect(rendered.markdown()).toBe('Programme\n\n- **09:00** Opening');

    await change('Speaker', 'Leo Losen');
    await change('Description', 'Main hall');
    expect(rendered.markdown()).toBe('Programme\n\n- **09:00** Opening | Leo Losen | Main hall');

    // current behaviour: with the speaker cleared, the description is
    // exported in the speaker position.
    await change('Speaker', '');
    expect(rendered.markdown()).toBe('Programme\n\n- **09:00** Opening | Main hall');
  });

  it('has named buttons for reordering, removing and adding', async () => {
    const rendered = await renderEditor({ initialMarkdown: '- **09:00** One', plugins });
    await rendered.exportMarkdown();
    const wrapper = rendered.container.querySelector('.schedule-item-wrapper') as Element;

    expect(
      [...wrapper.querySelectorAll('[class^="schedule-item-"]:not(input):not(div)')].map(
        (control) => [control.tagName, control.getAttribute('type'), control.ariaLabel]
      )
    ).toEqual([
      ['BUTTON', 'button', 'Reorder schedule item'],
      ['BUTTON', 'button', 'Remove schedule item'],
      ['BUTTON', 'button', 'Add schedule item'],
    ]);
  });

  it('reorders items with the arrow keys on the handle, which keeps focus', async () => {
    const rendered = await renderEditor({
      initialMarkdown: 'Programme\n\n- **09:00** One\n- **10:00** Two\n- **11:00** Three',
      plugins,
    });
    const handle = (title: string) =>
      (screen.getByDisplayValue(title).closest('.schedule-item-editor') as Element).querySelector(
        '.schedule-item-drag'
      ) as HTMLElement;
    const press = async (title: string, key: string) => {
      await act(async () => {
        handle(title).focus();
        fireEvent.keyDown(handle(title), { key });
      });
    };
    const titles = () =>
      [...rendered.container.querySelectorAll<HTMLInputElement>('.schedule-item-title')].map(
        (input) => input.value
      );

    await press('One', 'ArrowDown');
    expect(titles()).toEqual(['Two', 'One', 'Three']);
    expect(document.activeElement).toBe(handle('One'));

    await press('One', 'ArrowDown');
    expect(titles()).toEqual(['Two', 'Three', 'One']);

    // The last item stays where it is, and so does the first: an item does
    // not move past what is not a schedule item.
    await press('One', 'ArrowDown');
    expect(titles()).toEqual(['Two', 'Three', 'One']);

    await press('Three', 'ArrowUp');
    expect(titles()).toEqual(['Three', 'Two', 'One']);
    expect(document.activeElement).toBe(handle('Three'));

    await press('Three', 'ArrowUp');
    expect(titles()).toEqual(['Three', 'Two', 'One']);
    expect(rendered.markdown()).toBe(
      'Programme\n\n- **11:00** Three\n\n- **10:00** Two\n\n- **09:00** One'
    );
  });

  it('adds an item after the last one and removes items', async () => {
    const rendered = await renderEditor({
      initialMarkdown: '- **09:00** One\n- **10:00** Two',
      plugins,
    });
    // current behaviour: the add button shows up after the first editor
    // update, not straight after loading. Only the last item of a run has it.
    expect(screen.queryAllByLabelText('Add schedule item')).toHaveLength(0);
    await rendered.exportMarkdown();
    expect(screen.getAllByLabelText('Add schedule item')).toHaveLength(1);

    await click(screen.getByLabelText('Add schedule item'));
    expect(rendered.markdown()).toBe('- **09:00** One\n\n- **10:00** Two\n\n- **** ');

    await click(screen.getAllByLabelText('Remove schedule item')[2] as Element);
    await click(screen.getAllByLabelText('Remove schedule item')[0] as Element);
    expect(rendered.markdown()).toBe('- **10:00** Two');

    // The last remaining item is replaced by an empty paragraph.
    await click(screen.getByLabelText('Remove schedule item'));
    expect(rendered.markdown()).toBe('');
    expect(outline(rendered.editor)).toEqual(['paragraph']);
  });
});
