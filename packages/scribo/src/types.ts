import type { Transformer } from '@lexical/markdown';
import type { AnyLexicalExtensionArgument, Klass, LexicalNode } from 'lexical';
import type { ComponentType } from 'react';

export interface ScriboToolbarButton {
  /** Unique key */
  key: string;
  /** Tooltip / aria-label */
  label: string;
  /** CSS class for the icon */
  iconClass?: string;
  /** Called when the button is clicked */
  onSelect: (editor: import('lexical').LexicalEditor) => void;
}

export interface ScriboPlugin {
  /** Unique name for the plugin */
  name: string;
  /** Lexical nodes to register */
  nodes?: Klass<LexicalNode>[];
  /** Markdown transformers (placed before built-in transformers) */
  transformers?: Transformer[];
  /** Buttons to add to the toolbar */
  toolbarButtons?: ScriboToolbarButton[];
  /** React components to render inside the LexicalComposer (must accept no props) */
  editorPlugins?: ComponentType<object>[];
  /**
   * A Lexical extension that is the plugin. When it is set, the editor loads
   * it and takes the nodes, transformers and toolbar items from it, and
   * `nodes`, `transformers` and `toolbarButtons` above only describe the
   * plugin to code that reads them. `editorPlugins` are rendered either way.
   */
  extension?: AnyLexicalExtensionArgument;
}
