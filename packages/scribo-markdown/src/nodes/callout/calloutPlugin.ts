import type { ScriboPlugin } from '../../types.js';
import { CalloutPlugin } from './CalloutComponent.js';
import { CalloutExtension, INSERT_CALLOUT_COMMAND } from './CalloutExtension.js';
import { CalloutNode } from './CalloutNode.js';
import { CALLOUT_TRANSFORMER } from './CalloutTransformer.js';

/**
 * The callout as a `ScriboPlugin`, for the `plugins` prop. The plugin is
 * `CalloutExtension`; the other fields describe it in the 0.10 shape.
 */
export const calloutPlugin: ScriboPlugin = {
  name: 'callout',
  extension: CalloutExtension,
  nodes: [CalloutNode],
  transformers: [CALLOUT_TRANSFORMER],
  editorPlugins: [CalloutPlugin],
  toolbarButtons: [
    {
      key: 'callout',
      label: 'Callout',
      iconClass: 'alert',
      onSelect: (editor) => {
        editor.dispatchCommand(INSERT_CALLOUT_COMMAND, 'NOTE');
      },
    },
  ],
};
