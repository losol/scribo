// The stylesheet is built in import order. These four keep the order they
// have had since before the editor was rebuilt on extensions.
import './plugins/FloatingLinkEditorPlugin.css';
import './themes/EditorTheme.css';
import './ui/ContentEditable.css';
import './ui/Placeholder.css';

import { $exportMarkdown } from '@eventuras/scribo-core/markdown';
import { Placeholder } from '@eventuras/scribo-react';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { $getRoot, type EditorState, type LexicalEditor } from 'lexical';
import type React from 'react';
import { useState } from 'react';
import { createMarkdownEditorExtension } from './extensions/markdownEditorExtension.js';
import AutoLinkPlugin from './plugins/AutoLinkPlugin.js';
import FloatingLinkEditorPlugin from './plugins/FloatingLinkEditorPlugin.js';
import ToolbarPlugin from './plugins/ToolbarPlugin.js';
import type { ScriboPlugin } from './types.js';
import ContentEditable from './ui/ContentEditable.js';

export type onChangeMisc = {
  plainText: string;
};
export interface MarkdownEditorProps {
  initialMarkdown?: string;
  className?: string;
  plugins?: ScriboPlugin[];
  onChange?: (markdown: string, misc: onChangeMisc) => void;
  onBlur?: () => void;
  placeholder?: string;
  'data-testid'?: string;
  id?: string;
}

const MarkdownEditor: React.FC<MarkdownEditorProps> = (props) => {
  const [isLinkEditMode, setIsLinkEditMode] = useState<boolean>(false);

  const [floatingAnchorElem, setFloatingAnchorElem] = useState<HTMLDivElement | undefined>(
    undefined
  );

  const onRef = (_floatingAnchorElem: HTMLDivElement) => {
    if (_floatingAnchorElem !== null) {
      setFloatingAnchorElem(_floatingAnchorElem);
    }
  };

  // The editor is made once, from the props of the first render: a new
  // extension would be a new editor, and the document would be lost. So, as
  // before, later changes to `plugins` and `initialMarkdown` do not reach the
  // editor's nodes or content.
  const [extension] = useState(() =>
    createMarkdownEditorExtension({
      plugins: props.plugins,
      initialMarkdown: props.initialMarkdown,
    })
  );

  const editorPlugins = (props.plugins ?? []).flatMap((p) => p.editorPlugins ?? []);

  const internalOnChange = (editorState: EditorState, editor: LexicalEditor) => {
    editorState.read(
      () => {
        const markdown = $exportMarkdown();
        const plainText = $getRoot().getTextContent();
        props.onChange?.(markdown, { plainText });
      },
      { editor }
    );
  };

  return (
    <div className={props.className}>
      <LexicalExtensionComposer extension={extension} contentEditable={null}>
        <div
          className="editor-shell"
          onBlur={props.onBlur}
          data-testid={props['data-testid']}
          id={props.id}
        >
          <ToolbarPlugin setIsLinkEditMode={setIsLinkEditMode} />
          <div className="editor-container rich-text">
            <AutoLinkPlugin />
            <FloatingLinkEditorPlugin
              anchorElem={floatingAnchorElem}
              isLinkEditMode={isLinkEditMode}
              setIsLinkEditMode={setIsLinkEditMode}
            />
            <div className="editor-scroller">
              <div
                className="editor"
                ref={onRef}
                id={props.id ? `${props.id}-editable` : undefined}
              >
                <ContentEditable />
              </div>
            </div>
            <Placeholder className="Placeholder__root">{props.placeholder}</Placeholder>
          </div>
          {props.onChange && <OnChangePlugin onChange={internalOnChange} />}
          {editorPlugins.map((Plugin) => (
            <Plugin key={Plugin.displayName ?? Plugin.name} />
          ))}
        </div>
      </LexicalExtensionComposer>
    </div>
  );
};

export default MarkdownEditor;
