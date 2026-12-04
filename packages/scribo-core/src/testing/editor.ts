import { buildEditorFromExtensions } from '@lexical/extension';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type AnyLexicalExtensionArgument,
  defineExtension,
  type LexicalEditorWithDispose,
} from 'lexical';

/** Builds an editor from the extensions, without a DOM root. */
export function buildEditor(
  ...dependencies: AnyLexicalExtensionArgument[]
): LexicalEditorWithDispose {
  return buildEditorFromExtensions(defineExtension({ name: '[test]', dependencies }));
}

/** Replaces the document with one paragraph of text and selects all of it. */
export function setText(editor: LexicalEditorWithDispose, text: string): void {
  editor.update(
    () => {
      const paragraph = $createParagraphNode().append($createTextNode(text));
      $getRoot().clear().append(paragraph);
      paragraph.select(0, paragraph.getChildrenSize());
    },
    { discrete: true }
  );
}

/** The type of every top-level block. */
export function blockTypes(editor: LexicalEditorWithDispose): string[] {
  return editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((node) => node.getType())
  );
}
