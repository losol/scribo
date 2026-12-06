// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { $getRoot } from 'lexical';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MarkdownInput, { type MarkdownInputProps } from './MarkdownInput.js';
import { createEditorCapture, select, typeText, updateEditor } from './testing/renderEditor.js';

/**
 * `MarkdownInput` in a native form: the hidden input that carries the
 * Markdown, `defaultValue`, and the `maxLength` error. The expected values
 * record the behaviour of 0.10.7.
 */

afterEach(cleanup);

async function renderInForm(props: Partial<MarkdownInputProps> = {}) {
  const capture = createEditorCapture();
  const view = render(
    <form>
      <MarkdownInput name="description" {...props} plugins={[capture.plugin]} />
    </form>
  );
  await act(async () => {});

  const form = view.container.querySelector('form') as HTMLFormElement;
  const editor = capture.getEditor();
  return {
    ...view,
    editor,
    formValue: () => new FormData(form).get('description'),
    /** Puts the caret at the end and types. */
    type: async (text: string) => {
      await select(editor);
      await typeText(editor, text);
    },
  };
}

describe('MarkdownInput', () => {
  it('submits an empty string when nothing is entered', async () => {
    const { formValue, container } = await renderInForm();

    expect(formValue()).toBe('');
    const input = container.querySelector('input[name="description"]') as HTMLInputElement;
    expect(input.type).toBe('hidden');
  });

  it('submits defaultValue untouched until the first edit', async () => {
    const { formValue } = await renderInForm({ defaultValue: '# Hello\n\nSome __bold__ text' });

    // current behaviour: the hidden input holds the string that was passed
    // in, not what the editor would export (which writes bold as "**").
    expect(formValue()).toBe('# Hello\n\nSome __bold__ text');
  });

  it('shows defaultValue in the editor', async () => {
    const { container } = await renderInForm({ defaultValue: '# Hello\n\nSome **bold** text' });
    const editable = container.querySelector('[contenteditable="true"]') as HTMLElement;

    expect(editable.querySelector('h1')?.textContent).toBe('Hello');
    expect(editable.querySelector('strong')?.textContent).toBe('bold');
  });

  it('submits the exported Markdown after an edit', async () => {
    const { formValue, type } = await renderInForm({
      defaultValue: '# Hello\n\nSome __bold__ text',
    });

    await type('!');

    expect(formValue()).toBe('# Hello\n\nSome **bold** text!');
  });

  it('submits what is typed, with Markdown shortcuts applied', async () => {
    const { formValue, type } = await renderInForm();

    await type('- one');

    expect(formValue()).toBe('- one');
  });

  it('calls onChange with the Markdown only', async () => {
    const onChange = vi.fn();
    const { type } = await renderInForm({ onChange });
    expect(onChange).not.toHaveBeenCalled();

    await type('Hi');

    expect(onChange).toHaveBeenLastCalledWith('Hi');
    // current behaviour: onChange also fires when only the selection moves,
    // so there are calls with '' from placing the caret before the typing.
    expect(onChange.mock.calls.at(0)).toEqual(['']);
    expect(onChange.mock.calls.slice(-2)).toEqual([['H'], ['Hi']]);
  });

  it('shows an error while the Markdown is longer than maxLength', async () => {
    const { formValue, type, editor } = await renderInForm({
      defaultValue: '**bold**',
      maxLength: 10,
      errorClassName: 'error',
    });
    expect(screen.queryByRole('alert')).toBeNull();

    // "**bold!!**" is 10 characters, of which 6 are visible: the limit counts
    // the Markdown, markers included.
    await type('!!');
    expect(formValue()).toBe('**bold!!**');
    expect(screen.queryByRole('alert')).toBeNull();

    await type('!');
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Maximum 10 characters allowed (currently 11)');
    expect(alert.className).toBe('error');
    // current behaviour: the error is only a message. The text is not cut
    // and the too long value is still submitted.
    expect(formValue()).toBe('**bold!!!**');

    await updateEditor(editor, () => {
      $getRoot().clear();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(formValue()).toBe('');
  });

  it('does not check a defaultValue that is already too long', async () => {
    await renderInForm({ defaultValue: 'A long default value', maxLength: 5 });

    // current behaviour: the length is checked on change only.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders the label, ids and class names', async () => {
    const { container } = await renderInForm({
      label: 'Description',
      placeholder: 'Enter markdown…',
      className: 'field',
      labelClassName: 'field-label',
      editorClassName: 'field-editor',
      'data-testid': 'description-field',
    });

    const wrapper = container.querySelector('form')?.firstElementChild;
    expect(wrapper?.className).toBe('field');
    const label = screen.getByText('Description');
    expect(label.className).toBe('field-label');
    // The id falls back to the name; the label points at the editor shell.
    expect(label.getAttribute('for')).toBe('description');
    const shell = container.querySelector('#description');
    expect(shell?.className).toBe('editor-shell');
    expect(shell?.getAttribute('data-testid')).toBe('description-field');
    expect(shell?.parentElement?.className).toBe('field-editor');
    expect(container.querySelector('#description-editable')?.className).toBe('editor');
    expect(container.querySelector('.Placeholder__root')?.textContent).toBe('Enter markdown…');
  });

  it('uses id instead of name when given', async () => {
    const { container, formValue } = await renderInForm({ id: 'event-description', label: 'Text' });

    expect(screen.getByText('Text').getAttribute('for')).toBe('event-description');
    expect(container.querySelector('#event-description')?.className).toBe('editor-shell');
    expect(formValue()).toBe('');
  });
});
