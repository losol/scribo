import { BaseExtension, MARKDOWN_EXTENSION_NAME, toolbarItems } from '@eventuras/scribo-core';
import type { ViewKind } from '@eventuras/scribo-music-core/score';
import { type Signal, signal } from '@lexical/extension';
import {
  $getNodeByKey,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_LOW,
  declarePeerDependency,
  defineExtension,
  KEY_ENTER_COMMAND,
  type LexicalEditor,
  type LexicalExtension,
  mergeRegister,
  type NodeKey,
  safeCast,
} from 'lexical';
import {
  $getSelectedNotationNode,
  $insertNotation,
  DEFAULT_NOTATION_SOURCE,
  EDIT_NOTATION_COMMAND,
  INSERT_NOTATION_COMMAND,
  NOTATION_ITEM,
} from './commands.js';
import { closeNotationSource, openNotationSource } from './editing.js';
import { NOTATION_EXTENSION_NAME } from './names.js';
import { $isNotationNode, NotationNode } from './nodes.js';
import { notationTransformer } from './notation-transformer.js';

/** What a notation decorator is given to draw one block. */
export interface NotationDecoration {
  editor: LexicalEditor;
  nodeKey: NodeKey;
  /** The block's source, as written. */
  source: string;
  /** The view the block asks for, or null for the part's own. */
  view: ViewKind | null;
}

/**
 * Draws a notation block inside its element. What it returns is the node's
 * decoration, for whatever renders the editor's decorators; with React it is
 * an element.
 */
export type NotationDecorator = (block: NotationDecoration) => unknown;

export interface NotationConfig {
  /**
   * Draws the blocks. Null in an editor that draws nothing, such as one on a
   * server. `NotationReactExtension` of `@eventuras/scribo-notation/react`
   * sets it.
   */
  decorateNotation: NotationDecorator | null;
  /** The source a block inserted from the toolbar, or by the Markdown shortcut, starts with. */
  defaultSource: string;
}

export interface NotationOutput {
  /**
   * The key of the block whose source is open to be edited, or null. A state
   * of the view, kept beside the document and never written to it.
   */
  editing: Signal<NodeKey | null>;
  decorateNotation: NotationDecorator | null;
  defaultSource: string;
}

/**
 * What this extension knows of the core's Markdown extension: its name and
 * that its config takes transformers. Written out, and not taken from
 * `@eventuras/scribo-core/markdown`, so that no declaration of the root entry
 * names `@lexical/markdown`, an optional peer.
 */
type MarkdownPeer = LexicalExtension<
  { transformers: unknown[] },
  typeof MARKDOWN_EXTENSION_NAME,
  unknown,
  unknown
>;

/**
 * Written music in an editor: the notation block, a command and a toolbar item
 * that insert one, Enter on a selected block to open its source, and, with the
 * core's Markdown extension, a block as a fenced `notation` code block.
 *
 * It draws nothing itself. Add `NotationReactExtension` from
 * `@eventuras/scribo-notation/react` to draw the blocks with React.
 *
 * ```ts
 * dependencies: [BaseExtension, NotationExtension]
 * // With another source for new blocks:
 * dependencies: [configExtension(NotationExtension, { defaultSource: '3/4 | h.' })]
 * ```
 */
export const NotationExtension = defineExtension({
  name: NOTATION_EXTENSION_NAME,
  nodes: [NotationNode],
  dependencies: [BaseExtension],
  config: safeCast<NotationConfig>({
    decorateNotation: null,
    defaultSource: DEFAULT_NOTATION_SOURCE,
  }),
  peerDependencies: [
    toolbarItems(NOTATION_ITEM),
    declarePeerDependency<MarkdownPeer>(MARKDOWN_EXTENSION_NAME, {
      transformers: [notationTransformer],
    }),
  ],
  build(_editor, config): NotationOutput {
    return {
      editing: signal<NodeKey | null>(null),
      decorateNotation: config.decorateNotation,
      defaultSource: config.defaultSource,
    };
  },
  register(editor, config, state) {
    const { editing } = state.getOutput();
    return mergeRegister(
      editor.registerCommand(
        INSERT_NOTATION_COMMAND,
        (payload) => {
          const given = typeof payload === 'string' ? { source: payload } : payload;
          const node = $insertNotation(given?.source ?? config.defaultSource, given?.view ?? null);
          if (!node) return false;
          openNotationSource(editor, node.getKey());
          return true;
        },
        COMMAND_PRIORITY_EDITOR
      ),
      editor.registerCommand(
        EDIT_NOTATION_COMMAND,
        (key) => {
          const node = key === undefined ? $getSelectedNotationNode() : $getNodeByKey(key);
          return $isNotationNode(node) && openNotationSource(editor, node.getKey());
        },
        COMMAND_PRIORITY_EDITOR
      ),
      // Enter on a selected block opens its source: the keyboard's way in,
      // as a click is the pointer's. Ahead of rich text, which would add a
      // paragraph after the block.
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          const node = $getSelectedNotationNode();
          if (!node || !openNotationSource(editor, node.getKey())) return false;
          event?.preventDefault();
          return true;
        },
        COMMAND_PRIORITY_LOW
      ),
      // A block that is gone, or an editor made read-only, has no source open.
      editor.registerUpdateListener(({ editorState }) => {
        const key = editing.peek();
        if (key === null) return;
        const gone = editorState.read(() => !$isNotationNode($getNodeByKey(key)));
        if (gone) closeNotationSource(editor, key);
      }),
      editor.registerEditableListener((editable) => {
        if (!editable) editing.value = null;
      })
    );
  },
});

/**
 * Writes a block's source and view, as one step of the history. Returns false
 * when there is no notation block of that key.
 */
export function setNotationSource(
  editor: LexicalEditor,
  key: NodeKey,
  source: string,
  view?: ViewKind | null
): boolean {
  let found = false;
  editor.update(
    () => {
      const node = $getNodeByKey(key);
      if (!$isNotationNode(node)) return;
      found = true;
      if (node.getSource() !== source) node.setSource(source);
      if (view !== undefined && node.getView() !== view) node.setView(view);
    },
    { discrete: true }
  );
  return found;
}
