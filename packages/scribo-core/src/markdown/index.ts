import { $getExtensionOutput, getExtensionDependencyFromEditor } from '@lexical/extension';
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  CHECK_LIST,
  CODE,
  HEADING,
  LINK,
  ORDERED_LIST,
  QUOTE,
  registerMarkdownShortcuts,
  TEXT_FORMAT_TRANSFORMERS,
  type Transformer,
  UNORDERED_LIST,
} from '@lexical/markdown';
import {
  type AnyLexicalExtension,
  declarePeerDependency,
  defineExtension,
  type ElementNode,
  type LexicalEditor,
  type NormalizedPeerDependency,
  safeCast,
} from 'lexical';
import {
  CHECKLIST_EXTENSION_NAME,
  CODE_BLOCKS_EXTENSION_NAME,
  HEADING_EXTENSION_NAME,
  LINKS_EXTENSION_NAME,
  LISTS_EXTENSION_NAME,
  MARKDOWN_EXTENSION_NAME,
  QUOTE_EXTENSION_NAME,
} from '../names.js';
import { registerTypedChecklistMarker } from './checklist-shortcut.js';

export interface MarkdownConfig {
  /**
   * Transformers contributed by other extensions. They are merged by
   * concatenation, in the order the extensions are built (the order of the
   * dependencies), and come before the stock ones, so they can override them.
   */
  transformers: Transformer[];
  /**
   * Whether to add Lexical's stock transformers for the text formats and for
   * each of the core's opt-in entries that the editor loads (heading, quote,
   * list, checklist, code, link).
   */
  stock: boolean;
  /** Whether typing Markdown turns into formatting. */
  shortcuts: boolean;
}

export interface MarkdownOutput {
  /** The contributed transformers followed by the stock ones. */
  transformers: Transformer[];
}

/**
 * The stock transformer(s) of each opt-in entry, in the order Lexical's own
 * `TRANSFORMERS` has them: element, multiline element, text format, text
 * match. The text formats belong to the base and are always there. The
 * checklist is not in `TRANSFORMERS`; it has to come before the bullet list,
 * which would otherwise read `- [ ] item` as a bullet.
 */
const STOCK: ReadonlyArray<readonly [extensionName: string | null, Transformer[]]> = [
  [HEADING_EXTENSION_NAME, [HEADING]],
  [QUOTE_EXTENSION_NAME, [QUOTE]],
  [CHECKLIST_EXTENSION_NAME, [CHECK_LIST]],
  [LISTS_EXTENSION_NAME, [UNORDERED_LIST, ORDERED_LIST]],
  [CODE_BLOCKS_EXTENSION_NAME, [CODE]],
  [null, TEXT_FORMAT_TRANSFORMERS],
  [LINKS_EXTENSION_NAME, [LINK]],
];

/**
 * Markdown for an editor: import, export and typing shortcuts, with the
 * transformers that the other extensions contribute.
 *
 * It lives in its own entry and other extensions reach it as a peer
 * dependency, by name, so an app that never loads this entry needs no
 * `@lexical/markdown`. Contribute with {@link markdownTransformers}, or
 * without importing this entry at run time:
 *
 * ```ts
 * import type { MarkdownExtension } from '@eventuras/scribo-core/markdown';
 * import { declarePeerDependency, MARKDOWN_EXTENSION_NAME } from '@eventuras/scribo-core';
 *
 * peerDependencies: [
 *   declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
 *     transformers: [MY_TRANSFORMER],
 *   }),
 * ]
 * ```
 */
export const MarkdownExtension = defineExtension({
  name: MARKDOWN_EXTENSION_NAME,
  config: safeCast<MarkdownConfig>({ transformers: [], stock: true, shortcuts: true }),
  mergeConfig(config, overrides) {
    return {
      transformers: overrides.transformers
        ? [
            ...config.transformers,
            ...overrides.transformers.filter(
              (transformer) => !config.transformers.includes(transformer)
            ),
          ]
        : config.transformers,
      stock: overrides.stock ?? config.stock,
      shortcuts: overrides.shortcuts ?? config.shortcuts,
    };
  },
  // Naming the entries as peers builds them first, so `build` can ask which
  // of them the editor has. None of them is required.
  peerDependencies: STOCK.flatMap(([name]) =>
    name ? [declarePeerDependency<AnyLexicalExtension>(name)] : []
  ),
  build(_editor, config, state): MarkdownOutput {
    const stock = config.stock
      ? STOCK.flatMap(([name, transformers]) =>
          name === null || state.getPeer<AnyLexicalExtension>(name) ? transformers : []
        )
      : [];
    return { transformers: [...config.transformers, ...stock] };
  },
  register(editor, config, state) {
    if (!config.shortcuts) {
      return () => {};
    }
    const unregister = registerMarkdownShortcuts(editor, state.getOutput().transformers);
    if (!config.stock || !state.getPeer<AnyLexicalExtension>(CHECKLIST_EXTENSION_NAME)) {
      return unregister;
    }
    const unregisterMarker = registerTypedChecklistMarker(editor);
    return () => {
      unregister();
      unregisterMarker();
    };
  },
});

/**
 * Contributes transformers to the Markdown extension. Put the result in an
 * extension's `peerDependencies`. It does nothing in an editor built without
 * {@link MarkdownExtension}.
 */
export function markdownTransformers(
  ...transformers: Transformer[]
): NormalizedPeerDependency<AnyLexicalExtension> {
  return declarePeerDependency<typeof MarkdownExtension>(MARKDOWN_EXTENSION_NAME, {
    transformers,
  });
}

/** The transformers of an editor built with {@link MarkdownExtension}. */
export function getMarkdownTransformers(editor: LexicalEditor): Transformer[] {
  return getExtensionDependencyFromEditor(editor, MarkdownExtension).output.transformers;
}

/**
 * Replaces the content of the root, or of `node`, with the Markdown, using the
 * editor's transformers. Call it inside an editor update.
 */
export function $importMarkdown(markdown: string, node?: ElementNode): void {
  $convertFromMarkdownString(markdown, $getExtensionOutput(MarkdownExtension).transformers, node);
}

/**
 * The root, or `node`, as Markdown, using the editor's transformers. Call it
 * inside an editor read or update.
 */
export function $exportMarkdown(node?: ElementNode): string {
  return $convertToMarkdownString($getExtensionOutput(MarkdownExtension).transformers, node);
}

/** The editor's document as Markdown. */
export function exportMarkdown(editor: LexicalEditor): string {
  return editor.getEditorState().read(() => $exportMarkdown(), { editor });
}

/** Replaces the editor's document with the Markdown. */
export function importMarkdown(editor: LexicalEditor, markdown: string): void {
  editor.update(() => $importMarkdown(markdown), { discrete: true });
}
