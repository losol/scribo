import {
  type AnyLexicalExtensionArgument,
  buildEditorFromExtensions,
  defineExtension,
  type LexicalEditorWithDispose,
} from '@eventuras/scribo-core';
import {
  $createRangeSelection,
  $getRoot,
  $isElementNode,
  $isTextNode,
  $setSelection,
  type LexicalCommand,
  type LexicalNode,
} from 'lexical';
import { $isChordNode } from '../nodes.js';

/** Builds an editor from the extensions, without a DOM root. */
export function buildEditor(
  ...dependencies: AnyLexicalExtensionArgument[]
): LexicalEditorWithDispose {
  return buildEditorFromExtensions(defineExtension({ name: '[test]', dependencies }));
}

/** Runs an update and commits it at once. */
export function update(editor: LexicalEditorWithDispose, fn: () => void): void {
  editor.update(fn, { discrete: true });
}

/** Reads from the editor's current state. */
export function read<T>(editor: LexicalEditorWithDispose, fn: () => T): T {
  return editor.getEditorState().read(fn, { editor });
}

function outline(node: LexicalNode, depth: number, out: string[]): string[] {
  const indent = '  '.repeat(depth);
  if ($isElementNode(node)) {
    const block = node.getChildren().some((child) => $isElementNode(child) && !child.isInline());
    if (block || node.getType() === 'song') {
      out.push(`${indent}${node.getType()}`);
      for (const child of node.getChildren()) outline(child, depth + 1, out);
    } else {
      out.push(`${indent}${node.getType()}: ${node.getTextContent()}`);
    }
  } else {
    out.push(`${indent}${node.getType()}: ${node.getTextContent()}`);
  }
  return out;
}

/**
 * The document as an outline, one block a line: `song-line: [G]Kaffen`. A
 * chord reads as its symbol in brackets, so a line reads as ChordPro.
 */
export function blocks(editor: LexicalEditorWithDispose): string[] {
  return read(editor, () =>
    $getRoot()
      .getChildren()
      .flatMap((child) => outline(child, 0, []))
  );
}

/** The children of the block at a path of child indices, text as text and chords in brackets. */
export function parts(editor: LexicalEditorWithDispose, ...path: number[]): string[] {
  return read(editor, () => {
    let node: LexicalNode = $getRoot();
    for (const index of path) {
      const child = $isElementNode(node) ? node.getChildAtIndex(index) : null;
      if (!child) throw new Error(`No node at ${path.join('.')}`);
      node = child;
    }
    if (!$isElementNode(node)) throw new Error('Not an element');
    return node
      .getChildren()
      .map((child) => ($isChordNode(child) ? `[${child.getSymbol()}]` : child.getTextContent()));
  });
}

/**
 * Puts a collapsed selection in the block at a path of child indices: at the
 * end of its text, or at `offset` in its first text node.
 */
export function $selectIn(path: number[], offset?: number): void {
  let node: LexicalNode = $getRoot();
  for (const index of path) {
    const child = $isElementNode(node) ? node.getChildAtIndex(index) : null;
    if (!child) throw new Error(`No node at ${path.join('.')}`);
    node = child;
  }
  if (!$isElementNode(node)) throw new Error('Not an element');
  const text = node.getChildren().find($isTextNode);
  if (offset === undefined || !text) {
    node.selectEnd();
    return;
  }
  const selection = $createRangeSelection();
  selection.anchor.set(text.getKey(), offset, 'text');
  selection.focus.set(text.getKey(), offset, 'text');
  $setSelection(selection);
}

/** Dispatches a command and commits what it did at once. Returns what the command returned. */
export function run<Payload>(
  editor: LexicalEditorWithDispose,
  command: LexicalCommand<Payload>,
  payload: Payload
): boolean {
  let handled = false;
  update(editor, () => {
    handled = editor.dispatchCommand(command, payload);
  });
  return handled;
}
