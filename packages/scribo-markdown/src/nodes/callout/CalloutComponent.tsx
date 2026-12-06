import './Callout.css';
import { getPeerDependencyFromEditor } from '@eventuras/scribo-core';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';

import {
  CALLOUT_EXTENSION_NAME,
  type CalloutExtension,
  registerCallout,
} from './CalloutExtension.js';

/**
 * Makes a callout's own controls (the type select and the remove button) work
 * in an editor that has the callout node but not `CalloutExtension`. With the
 * extension, which `calloutPlugin` brings, it does nothing: the extension has
 * already registered the same commands.
 */
export const CalloutPlugin = () => {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (getPeerDependencyFromEditor<typeof CalloutExtension>(editor, CALLOUT_EXTENSION_NAME)) {
      return;
    }
    return registerCallout(editor);
  }, [editor]);

  return null;
};
