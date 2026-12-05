/**
 * The names of the core's extensions, kept apart from the extensions
 * themselves. An extension that contributes to another one as a peer
 * dependency needs only the name at run time, with a type-only import of the
 * extension, so it does not load the other one's code.
 */
export const BASE_EXTENSION_NAME = '@eventuras/scribo-core/Base';
export const TOOLBAR_EXTENSION_NAME = '@eventuras/scribo-core/Toolbar';
export const MARKDOWN_EXTENSION_NAME = '@eventuras/scribo-core/Markdown';
export const HEADING_EXTENSION_NAME = '@eventuras/scribo-core/Heading';
export const QUOTE_EXTENSION_NAME = '@eventuras/scribo-core/Quote';
export const LISTS_EXTENSION_NAME = '@eventuras/scribo-core/Lists';
export const CHECKLIST_EXTENSION_NAME = '@eventuras/scribo-core/Checklist';
export const LINKS_EXTENSION_NAME = '@eventuras/scribo-core/Links';
export const CODE_BLOCKS_EXTENSION_NAME = '@eventuras/scribo-core/CodeBlocks';
