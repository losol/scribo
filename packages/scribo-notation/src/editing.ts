import { getPeerDependencyFromEditor, type ReadonlySignal, signal } from '@lexical/extension';
import type { LexicalEditor, NodeKey } from 'lexical';
import type { NotationExtension, NotationOutput } from './extension.js';
import { NOTATION_EXTENSION_NAME } from './names.js';

/**
 * Which block's source is open is a state of the editor's view, not of the
 * document: it is kept in a signal on the extension's output and never stored.
 * These look the extension up by name, so a module can use them without
 * importing it.
 */
function output(editor: LexicalEditor): NotationOutput | null {
  return (
    getPeerDependencyFromEditor<typeof NotationExtension>(editor, NOTATION_EXTENSION_NAME)
      ?.output ?? null
  );
}

/** What an editor without the notation extension has open: nothing, ever. */
const NONE: ReadonlySignal<NodeKey | null> = signal<NodeKey | null>(null);

/**
 * The key of the block whose source is open, as a signal to read or subscribe
 * to. Null when none is open. In an editor without the notation extension it
 * is always null.
 */
export function getNotationEditingSignal(editor: LexicalEditor): ReadonlySignal<NodeKey | null> {
  return output(editor)?.editing ?? NONE;
}

/** The key of the block whose source is open, or null. */
export function getEditingNotation(editor: LexicalEditor): NodeKey | null {
  return output(editor)?.editing.peek() ?? null;
}

/**
 * Opens the source of a block to be edited, and closes any other. Does
 * nothing in a read-only editor. The document is not touched.
 */
export function openNotationSource(editor: LexicalEditor, key: NodeKey): boolean {
  const editing = output(editor)?.editing;
  if (!editing || !editor.isEditable()) return false;
  editing.value = key;
  return true;
}

/**
 * Closes the open source, or only the given block's when a key is given. The
 * document is not touched: a renderer writes what was typed to the block
 * before it closes.
 */
export function closeNotationSource(editor: LexicalEditor, key?: NodeKey): void {
  const editing = output(editor)?.editing;
  if (!editing) return;
  if (key === undefined || editing.peek() === key) editing.value = null;
}

/** The source a new block starts with in this editor. */
export function getDefaultNotationSource(editor: LexicalEditor): string | null {
  return output(editor)?.defaultSource ?? null;
}
