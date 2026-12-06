import { configExtension, defineExtension } from 'lexical';
import { type NotationDecoration, NotationExtension } from '../extension.js';
import { NOTATION_REACT_EXTENSION_NAME } from '../names.js';
import { NotationBlock } from './notation-block.js';

/** The notation extension's `decorateNotation` for React: a block drawn as a {@link NotationBlock}. */
export function decorateNotationWithBlock(block: NotationDecoration) {
  return (
    <NotationBlock
      editor={block.editor}
      nodeKey={block.nodeKey}
      source={block.source}
      view={block.view}
    />
  );
}

/**
 * The notation extension, with its blocks drawn by React as {@link NotationBlock}s.
 * Mount the editor with Lexical's `LexicalExtensionComposer`, which renders the
 * decorations of its nodes.
 *
 * The notation node itself knows no React. Its `decorate` asks the notation
 * extension of its editor for the `decorateNotation` setting, and this
 * extension sets it. To draw blocks with a component of your own, set it
 * yourself:
 * `configExtension(NotationExtension, { decorateNotation: (block) => <MyBlock {...block} /> })`.
 *
 * ```tsx
 * const editor = defineExtension({
 *   name: 'my-editor',
 *   dependencies: [BaseExtension, NotationReactExtension],
 * });
 *
 * <LexicalExtensionComposer extension={editor} />
 * ```
 */
export const NotationReactExtension = defineExtension({
  name: NOTATION_REACT_EXTENSION_NAME,
  dependencies: [
    configExtension(NotationExtension, { decorateNotation: decorateNotationWithBlock }),
  ],
});
