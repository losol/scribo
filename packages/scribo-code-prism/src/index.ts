import type { CodeHighlighter } from '@eventuras/scribo-core/extensions/code';
import {
  CodePrismExtension,
  getCodeLanguageOptions,
  getLanguageFriendlyName,
  normalizeCodeLanguage,
  PrismTokenizer,
} from '@lexical/code-prism';
import { configExtension } from 'lexical';

/**
 * Prism's tokenizer without its fallback language. With the fallback, Lexical
 * gives a code block without a language the default one while colouring it,
 * so an unlabelled fence would come back from Markdown with a language.
 */
const tokenizer = { ...PrismTokenizer, defaultLanguage: null };

/**
 * Prism as a highlighter for Scribo's code blocks, on Lexical's
 * `@lexical/code-prism`.
 *
 * It supplies the language list and the alias normalisation for a language
 * picker. Colouring the code is a separate choice, made where the code blocks
 * are set up:
 *
 * ```ts
 * import { codeBlocks } from '@eventuras/scribo-core/extensions/code';
 * import { prismHighlighter } from '@eventuras/scribo-code-prism';
 *
 * // The language picker only:
 * dependencies: [...codeBlocks({ highlighter: prismHighlighter })]
 * // With the code coloured:
 * dependencies: [...codeBlocks({ highlighter: prismHighlighter, highlight: true })]
 * ```
 *
 * The colours come from the editor theme's `codeHighlight` classes; this
 * package ships no stylesheet.
 */
export const prismHighlighter: CodeHighlighter = {
  name: 'prism',
  extension: configExtension(CodePrismExtension, { tokenizer }),
  languages: getCodeLanguageOptions(),
  normalizeLanguage: normalizeCodeLanguage,
};

export {
  /** Lexical's extension that colours code blocks with Prism. */
  CodePrismExtension,
  /** The label of a language or alias, such as "TypeScript" for `ts`. */
  getLanguageFriendlyName,
  /** The Prism language of an alias, such as `typescript` for `ts`. */
  normalizeCodeLanguage,
};
