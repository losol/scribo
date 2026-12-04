import type { ScriboPlugin } from '../../types';
import { CalloutPlugin } from './CalloutComponent';
import { CalloutExtension, INSERT_CALLOUT_COMMAND } from './CalloutExtension';
import { CalloutNode } from './CalloutNode';
import { CALLOUT_TRANSFORMER } from './CalloutTransformer';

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
