import {
  type AnyLexicalExtensionArgument,
  buildEditorFromExtensions,
  defineExtension,
  type LexicalEditorWithDispose,
} from '@eventuras/scribo-core';
import { $getRoot, type LexicalCommand } from 'lexical';
import { $isNotationNode } from '../nodes.js';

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

/**
 * The document as an outline, one block a line: `paragraph: Before.`, and a
 * notation block as `notation[staff]: 3/4 | …` with its view, if it has one.
 */
export function blocks(editor: LexicalEditorWithDispose): string[] {
  return read(editor, () =>
    $getRoot()
      .getChildren()
      .map((node) =>
        $isNotationNode(node)
          ? `notation${node.getView() ? `[${node.getView()}]` : ''}: ${node.getSource()}`
          : `${node.getType()}: ${node.getTextContent()}`
      )
  );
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
