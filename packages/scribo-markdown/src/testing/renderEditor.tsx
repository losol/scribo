import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { act, render } from '@testing-library/react';
import {
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  INSERT_PARAGRAPH_COMMAND,
  type LexicalEditor,
  type LexicalNode,
  type SerializedLexicalNode,
} from 'lexical';
import { useEffect } from 'react';
import MarkdownEditor, { type MarkdownEditorProps } from '../MarkdownEditor.js';
import type { ScriboPlugin } from '../types.js';

// jsdom has no layout, and its Range lacks the rectangle methods Lexical calls
// when it scrolls the selection into view. Empty rectangles are enough.
if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}

/**
 * A plugin that hands the test the Lexical editor behind a mounted
 * `MarkdownEditor` or `MarkdownInput`. It uses the public
 * `ScriboPlugin.editorPlugins` hook, so tests can trigger updates without
 * reaching into the components.
 */
export function createEditorCapture(): { plugin: ScriboPlugin; getEditor: () => LexicalEditor } {
  let captured: LexicalEditor | undefined;
  const CaptureEditor = () => {
    const [editor] = useLexicalComposerContext();
    useEffect(() => {
      captured = editor;
    }, [editor]);
    return null;
  };
  return {
    plugin: { name: 'test-capture', editorPlugins: [CaptureEditor] },
    getEditor: () => {
      if (!captured) {
        throw new Error('The editor was not captured: is the component mounted?');
      }
      return captured;
    },
  };
}

/** Runs an editor update and waits for it, and React, to settle. */
export async function updateEditor(editor: LexicalEditor, fn: () => void): Promise<void> {
  await act(async () => {
    editor.update(fn, { discrete: true });
  });
}

/**
 * Focuses the editor and sets the selection, by default to the end of the
 * document. Focus comes first because jsdom moves the selection to the start
 * of a contenteditable element when it gains focus, which Lexical would
 * otherwise trigger on a later update and so lose the selection set here.
 */
export async function select(
  editor: LexicalEditor,
  $select: () => void = () => {
    $getRoot().selectEnd();
  }
): Promise<void> {
  await act(async () => {
    editor.getRootElement()?.focus();
  });
  await updateEditor(editor, $select);
}

/**
 * Types text at the selection, one character per update like a keyboard does,
 * which is what the Markdown shortcuts react to.
 */
export async function typeText(editor: LexicalEditor, text: string): Promise<void> {
  for (const character of text) {
    await updateEditor(editor, () => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) {
        throw new Error('Nothing is selected in the editor');
      }
      selection.insertText(character);
    });
  }
}

/** Presses Enter at the selection. */
export async function pressEnter(editor: LexicalEditor): Promise<void> {
  await act(async () => {
    editor.dispatchCommand(INSERT_PARAGRAPH_COMMAND, undefined);
  });
}

export interface RenderedEditor {
  /** The Lexical editor behind the rendered component. */
  editor: LexicalEditor;
  /** The Markdown from the most recent `onChange` call. */
  markdown: () => string | undefined;
  /** The plain text from the most recent `onChange` call. */
  plainText: () => string | undefined;
  /** How many times `onChange` has been called. */
  changeCount: () => number;
  /** Runs an editor update and waits for it, and React, to settle. */
  update: (fn: () => void) => Promise<void>;
  /**
   * Marks the root dirty, so `onChange` reports the document as it stands.
   * `onChange` is not called for the initial content, only after an update.
   */
  exportMarkdown: () => Promise<string | undefined>;
  container: HTMLElement;
  unmount: () => void;
}

/** Renders `MarkdownEditor` the way a consumer does, with `onChange` recorded. */
export async function renderEditor(
  props: Omit<MarkdownEditorProps, 'onChange'> = {}
): Promise<RenderedEditor> {
  const capture = createEditorCapture();
  const calls: Array<{ markdown: string; plainText: string }> = [];
  const view = render(
    <MarkdownEditor
      {...props}
      plugins={[...(props.plugins ?? []), capture.plugin]}
      onChange={(markdown, { plainText }) => calls.push({ markdown, plainText })}
    />
  );
  // Let effects and Lexical's queued microtasks run.
  await act(async () => {});

  const editor = capture.getEditor();
  const update = (fn: () => void) => updateEditor(editor, fn);

  return {
    editor,
    markdown: () => calls.at(-1)?.markdown,
    plainText: () => calls.at(-1)?.plainText,
    changeCount: () => calls.length,
    update,
    exportMarkdown: async () => {
      await update(() => {
        $getRoot().markDirty();
      });
      return calls.at(-1)?.markdown;
    },
    container: view.container,
    unmount: view.unmount,
  };
}

const TEXT_FORMATS = [
  'bold',
  'italic',
  'strikethrough',
  'underline',
  'code',
  'subscript',
  'superscript',
  'highlight',
] as const;

// Serialized fields that say nothing about what the Markdown turned into.
const IGNORED_FIELDS = new Set([
  'children',
  'type',
  'version',
  'text',
  'format',
  'detail',
  'mode',
  'style',
  'direction',
  'indent',
  'textFormat',
  'textStyle',
  'rel',
  'target',
]);

function $describeNode(node: LexicalNode, depth: number, lines: string[]): void {
  const json = node.exportJSON() as SerializedLexicalNode & Record<string, unknown>;
  const parts: string[] = [node.getType()];
  if ($isTextNode(node)) {
    const formats = TEXT_FORMATS.filter((format) => node.hasFormat(format));
    if (formats.length > 0) parts.push(`[${formats.join(',')}]`);
    parts.push(JSON.stringify(node.getTextContent()));
  }
  // By name: the order of a node's serialized fields is Lexical's, and changes
  // between versions without changing what the Markdown turned into.
  const fields = Object.entries(json).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [key, value] of fields) {
    if (IGNORED_FIELDS.has(key) || value === undefined || value === null || value === '') continue;
    parts.push(`${key}=${JSON.stringify(value)}`);
  }
  lines.push(`${'  '.repeat(depth)}${parts.join(' ')}`);
  if ($isElementNode(node)) {
    for (const child of node.getChildren()) {
      $describeNode(child, depth + 1, lines);
    }
  }
}

/**
 * The editor's document as an indented outline, one node per line: the node
 * type, text formats and text for text nodes, then the node's own serialized
 * fields. Tells apart cases where the Markdown survives only as plain text.
 */
export function outline(editor: LexicalEditor): string[] {
  const lines: string[] = [];
  editor.getEditorState().read(() => {
    for (const child of $getRoot().getChildren()) {
      $describeNode(child, 0, lines);
    }
  });
  return lines;
}

/** Markdown in, through a mounted `MarkdownEditor`, Markdown out. */
export async function roundTrip(
  markdown: string,
  plugins?: ScriboPlugin[]
): Promise<string | undefined> {
  const rendered = await renderEditor({ initialMarkdown: markdown, plugins });
  try {
    return await rendered.exportMarkdown();
  } finally {
    rendered.unmount();
  }
}
