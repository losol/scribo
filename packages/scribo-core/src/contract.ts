/**
 * The extension contract is Lexical's own extension API. It is re-exported
 * here so an extension written for Scribo imports it from one place, and so
 * the version in use is the one the core is pinned to.
 */
export {
  $getExtensionDependency,
  $getExtensionOutput,
  $getPeerDependency,
  buildEditorFromExtensions,
  getExtensionDependencyFromEditor,
  getPeerDependencyFromEditor,
  getPeerDependencyFromEditorOrThrow,
} from '@lexical/extension';
export type {
  AnyLexicalExtension,
  AnyLexicalExtensionArgument,
  LexicalEditorWithDispose,
  LexicalExtension,
  LexicalExtensionConfig,
  LexicalExtensionOutput,
} from 'lexical';
export {
  configExtension,
  declarePeerDependency,
  defineExtension,
  safeCast,
  shallowMergeConfig,
} from 'lexical';
