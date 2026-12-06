import type { ViewKind } from '@eventuras/scribo-music-core/score';
import { getPeerDependencyFromEditor } from '@lexical/extension';
import {
  $applyNodeReplacement,
  DecoratorNode,
  type LexicalEditor,
  type LexicalNode,
  type LexicalUpdateJSON,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import type { NotationExtension } from './extension.js';
import { NOTATION_EXTENSION_NAME } from './names.js';
import { isNotationView } from './source.js';

export type SerializedNotationNode = Spread<
  {
    /** The score in the text format, exactly as written. */
    source: string;
    /** The view asked for; absent, the part's own (see `suggestedView`). */
    view?: ViewKind;
  },
  SerializedLexicalNode
>;

/**
 * A block of written music: its source in the text format of `@eventuras/scribo-music-core/score`, kept
 * exactly as written, and the view it asks for, if any. The source is stored
 * whether or not it parses, so a block with a mistake in it is never lost; a
 * renderer shows the mistake.
 *
 * The text content of the block is its source.
 *
 * This class holds no React and no DOM beyond its own element. What is drawn
 * inside the element comes from the `decorateNotation` setting of the
 * notation extension, which `@eventuras/scribo-notation/react` sets; without
 * it the block decorates to nothing, as in an editor on a server.
 */
export class NotationNode extends DecoratorNode<unknown> {
  // Every stored property is assigned in the constructor, as the Yjs binding
  // copies a node's own properties.
  __source: string;
  __view: ViewKind | null;

  static getType(): string {
    return 'notation';
  }

  static clone(node: NotationNode): NotationNode {
    return new NotationNode(node.__source, node.__view, node.__key);
  }

  static importJSON(json: SerializedNotationNode): NotationNode {
    return $createNotationNode().updateFromJSON(json);
  }

  constructor(source = '', view: ViewKind | null = null, key?: NodeKey) {
    super(key);
    this.__source = source;
    this.__view = view;
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedNotationNode>): this {
    return super
      .updateFromJSON(json)
      .setSource(typeof json.source === 'string' ? json.source : '')
      .setView(isNotationView(json.view) ? json.view : null);
  }

  exportJSON(): SerializedNotationNode {
    const view = this.getView();
    return { ...super.exportJSON(), source: this.getSource(), ...(view ? { view } : {}) };
  }

  getSource(): string {
    return this.getLatest().__source;
  }

  setSource(source: string): this {
    const self = this.getWritable();
    self.__source = source;
    return self;
  }

  getView(): ViewKind | null {
    return this.getLatest().__view;
  }

  setView(view: ViewKind | null): this {
    const self = this.getWritable();
    self.__view = view;
    return self;
  }

  createDOM(): HTMLElement {
    const element = document.createElement('div');
    element.className = 'scribo-notation-block';
    return element;
  }

  updateDOM(): false {
    return false;
  }

  getTextContent(): string {
    return this.getSource();
  }

  isInline(): false {
    return false;
  }

  decorate(editor: LexicalEditor): unknown {
    const notation = getPeerDependencyFromEditor<typeof NotationExtension>(
      editor,
      NOTATION_EXTENSION_NAME
    );
    const decorate = notation?.output.decorateNotation;
    return decorate
      ? decorate({ editor, nodeKey: this.__key, source: this.__source, view: this.__view })
      : null;
  }
}

/** A notation block with a source, and a view if it asks for one. */
export function $createNotationNode(source = '', view: ViewKind | null = null): NotationNode {
  return $applyNodeReplacement(new NotationNode(source, view));
}

export function $isNotationNode(node: LexicalNode | null | undefined): node is NotationNode {
  return node instanceof NotationNode;
}
