import { prismHighlighter } from '@eventuras/scribo-code-prism';
import { BaseExtension, configExtension, ToolbarExtension } from '@eventuras/scribo-core';
import { codeBlocks } from '@eventuras/scribo-core/extensions/code';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import {
  LinksExtension,
  TOGGLE_SELECTION_LINK_COMMAND,
} from '@eventuras/scribo-core/extensions/link';
import { ListsExtension } from '@eventuras/scribo-core/extensions/list';
import { QuoteExtension } from '@eventuras/scribo-core/extensions/quote';
import { $importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { AutoLinkNode, LinkExtension } from '@lexical/link';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type AnyLexicalExtension,
  COMMAND_PRIORITY_LOW,
  defineExtension,
} from 'lexical';
import EditorTheme from '../themes/EditorTheme.js';
import type { ScriboPlugin } from '../types.js';
import { $toggleSelectionLink } from '../utils/placeholderLink.js';
import { validateUrl } from '../utils/url.js';
import { scriboPluginExtension } from './scriboPluginExtension.js';

function $setInitialMarkdown(initialMarkdown: string): void {
  // Unescape backslash-escaped markdown characters
  const unescapedMarkdown = initialMarkdown.replaceAll(/\\([*_`[\]()#+-])/g, '$1');
  try {
    $importMarkdown(unescapedMarkdown);
  } catch (err) {
    // Markdown parsing threw (e.g. a transformer bug). Fall back to plain
    // text so the field stays editable and content isn't lost — better
    // than crashing the whole tree and propagating to the page boundary.
    console.error('Scribo: markdown parse failed, falling back to plain text', err);
    const root = $getRoot();
    root.clear();
    const paragraph = $createParagraphNode();
    paragraph.append($createTextNode(unescapedMarkdown));
    root.append(paragraph);
  }
}

export interface MarkdownEditorExtensionOptions {
  plugins?: ScriboPlugin[];
  initialMarkdown?: string;
}

/**
 * The Markdown editor as one Lexical extension: the preset of core extensions
 * that `MarkdownEditor` mounts, with the plugins in front.
 *
 * The plugins come first among the dependencies because that order is the
 * order of their toolbar buttons and of their Markdown transformers, which
 * have to come before the stock ones.
 */
export function createMarkdownEditorExtension({
  plugins = [],
  initialMarkdown,
}: MarkdownEditorExtensionOptions = {}): AnyLexicalExtension {
  return defineExtension({
    name: '@eventuras/scribo-markdown/MarkdownEditor',
    namespace: 'ScriboMarkdown',
    theme: EditorTheme,
    // Lexical's React horizontal rule. Nothing creates one from Markdown; the
    // node is registered so a document that holds one still loads.
    // The auto link node is for `AutoLinkPlugin`, see there.
    nodes: [HorizontalRuleNode, AutoLinkNode],
    onError: (error: Error) => {
      throw error;
    },
    $initialEditorState: initialMarkdown ? () => $setInitialMarkdown(initialMarkdown) : undefined,
    dependencies: [
      ...plugins.map((plugin, index) => scriboPluginExtension(plugin, index)),
      BaseExtension,
      HeadingExtension,
      ListsExtension,
      QuoteExtension,
      // Prism supplies the language list for the picker. The code is not
      // coloured: highlighting has never been switched on in Scribo.
      ...codeBlocks({ highlighter: prismHighlighter, highlight: false }),
      // Only complete URLs with a supported protocol become links, from the
      // link editor and from a URL pasted over a selection.
      configExtension(LinkExtension, { validateUrl }),
      LinksExtension,
      // The toolbar has bold, italic and link; the base also offers these two.
      configExtension(ToolbarExtension, { hidden: ['strikethrough', 'inline-code'] }),
      MarkdownExtension,
    ],
    register(editor) {
      // The toolbar's link button. The core's own handler sends its default
      // URL, "https://", through `TOGGLE_LINK_COMMAND`, where `validateUrl`
      // rightly turns it down. This one comes first and inserts the
      // placeholder directly.
      return editor.registerCommand(
        TOGGLE_SELECTION_LINK_COMMAND,
        () => {
          $toggleSelectionLink();
          return true;
        },
        COMMAND_PRIORITY_LOW
      );
    },
  });
}
