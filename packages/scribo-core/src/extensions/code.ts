import { $createCodeNode, $isCodeNode, CodeExtension } from '@lexical/code-core';
import { $getPeerDependency } from '@lexical/extension';
import { $setBlocksType } from '@lexical/selection';
import {
  $getSelection,
  $isRangeSelection,
  type AnyLexicalExtensionArgument,
  COMMAND_PRIORITY_EDITOR,
  configExtension,
  createCommand,
  defineExtension,
  type LexicalCommand,
  mergeRegister,
  safeCast,
} from 'lexical';
import { BaseExtension } from '../base.js';
import { CODE_BLOCKS_EXTENSION_NAME } from '../names.js';
import { $getSelectedBlock } from '../selection.js';
import { toolbarItem, toolbarItems } from '../toolbar.js';

/**
 * What a syntax highlighter gives the editor. Code blocks work without one:
 * they are then plain, and there is no language to pick.
 *
 * The core knows no highlighter. One comes from its own package, such as
 * `@eventuras/scribo-code-prism`, and an app may write another.
 */
export interface CodeHighlighter {
  /** A name for messages and debugging, such as "prism". */
  name: string;
  /**
   * The Lexical extension that colours the code. {@link codeBlocks} loads it
   * only when highlighting is asked for. A highlighter may leave it out and
   * supply just the language list.
   */
  extension?: AnyLexicalExtensionArgument;
  /** The languages for a language picker, as `[value, label]` pairs. */
  languages: ReadonlyArray<readonly [value: string, label: string]>;
  /** Maps an alias to the language's value in `languages`, such as `ts` to `typescript`. */
  normalizeLanguage?: (language: string) => string;
  /**
   * The specifier of a stylesheet with the highlighter's colours, for the app
   * to import, when the highlighter ships one.
   */
  stylesheet?: string;
}

export interface CodeBlocksConfig {
  highlighter: CodeHighlighter | null;
}

export interface CodeBlocksOutput {
  highlighter: CodeHighlighter | null;
  /** The highlighter's languages, empty without one. */
  languages: ReadonlyArray<readonly [value: string, label: string]>;
  /** The highlighter's normalisation, or the language unchanged. */
  normalizeLanguage: (language: string) => string;
  /** The label of a language, or its normalised value when it is not in the list. */
  getLanguageLabel: (language: string) => string;
}

/** Turns the selection into a code block. */
export const FORMAT_CODE_BLOCK_COMMAND: LexicalCommand<void> = createCommand(
  'SCRIBO_FORMAT_CODE_BLOCK_COMMAND'
);

/** Sets the language of the code block the selection is in. */
export const SET_CODE_LANGUAGE_COMMAND: LexicalCommand<string> = createCommand(
  'SCRIBO_SET_CODE_LANGUAGE_COMMAND'
);

export const CODE_BLOCK_ITEM = toolbarItem({
  id: 'code',
  group: 'block',
  order: 50,
  label: 'Code Block',
  icon: 'code',
  command: FORMAT_CODE_BLOCK_COMMAND,
  $isActive: () => $isCodeNode($getSelectedBlock()),
});

/**
 * The language of the code block the selection is in, normalised by the
 * highlighter: an empty string when the block has none, null outside a code
 * block.
 */
export function $getSelectedCodeLanguage(): string | null {
  const block = $getSelectedBlock();
  if (!$isCodeNode(block)) {
    return null;
  }
  const language = block.getLanguage();
  if (!language) {
    return '';
  }
  const codeBlocks = $getPeerDependency<typeof CodeBlocksExtension>(CODE_BLOCKS_EXTENSION_NAME);
  return codeBlocks ? codeBlocks.output.normalizeLanguage(language) : language;
}

function $formatCodeBlock(): void {
  if ($isCodeNode($getSelectedBlock())) {
    return;
  }
  let selection = $getSelection();
  if (selection === null) {
    return;
  }
  if (selection.isCollapsed()) {
    $setBlocksType(selection, () => $createCodeNode());
    return;
  }
  const textContent = selection.getTextContent();
  selection.insertNodes([$createCodeNode()]);
  selection = $getSelection();
  if ($isRangeSelection(selection)) {
    selection.insertRawText(textContent);
  }
}

/**
 * Code blocks on Lexical's `@lexical/code-core`: the nodes, the command, the
 * toolbar item and, with the Markdown extension, the ``` fence. No syntax
 * highlighter is included; pass one in `highlighter`, see {@link codeBlocks}.
 */
export const CodeBlocksExtension = defineExtension({
  name: CODE_BLOCKS_EXTENSION_NAME,
  config: safeCast<CodeBlocksConfig>({ highlighter: null }),
  dependencies: [BaseExtension, CodeExtension],
  peerDependencies: [toolbarItems(CODE_BLOCK_ITEM)],
  build(_editor, { highlighter }): CodeBlocksOutput {
    const languages = highlighter?.languages ?? [];
    const normalizeLanguage = highlighter?.normalizeLanguage ?? ((language: string) => language);
    return {
      highlighter,
      languages,
      normalizeLanguage,
      getLanguageLabel(language) {
        const value = normalizeLanguage(language);
        return languages.find(([candidate]) => candidate === value)?.[1] ?? value;
      },
    };
  },
  register(editor) {
    return mergeRegister(
      editor.registerCommand(
        FORMAT_CODE_BLOCK_COMMAND,
        () => {
          $formatCodeBlock();
          return true;
        },
        COMMAND_PRIORITY_EDITOR
      ),
      editor.registerCommand(
        SET_CODE_LANGUAGE_COMMAND,
        (language) => {
          if (!editor.isEditable()) {
            return false;
          }
          const block = $getSelectedBlock();
          if (!$isCodeNode(block)) {
            return false;
          }
          block.setLanguage(language);
          return true;
        },
        COMMAND_PRIORITY_EDITOR
      )
    );
  },
});

export interface CodeBlocksOptions {
  /** The highlighter that supplies the language list. Omit for plain code blocks. */
  highlighter?: CodeHighlighter;
  /**
   * Whether to colour the code, by loading the highlighter's extension. Off
   * unless asked for: a highlighter can serve the language picker alone.
   */
  highlight?: boolean;
}

/**
 * The extensions for code blocks, to spread into an extension's
 * `dependencies`: `...codeBlocks({ highlighter, highlight: true })`.
 */
export function codeBlocks(options: CodeBlocksOptions = {}): AnyLexicalExtensionArgument[] {
  const { highlighter, highlight = false } = options;
  if (!highlighter) {
    return [CodeBlocksExtension];
  }
  return [
    configExtension(CodeBlocksExtension, { highlighter }),
    ...(highlight && highlighter.extension ? [highlighter.extension] : []),
  ];
}
