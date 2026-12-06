import type { MultilineElementTransformer } from '@lexical/markdown';
import { notationTransformer } from './notation-transformer.js';

/**
 * A notation block in Markdown: a fenced code block with the language
 * `notation`, holding the score in the text format of `@eventuras/scribo-music-core/score`, and a view
 * after the language if the block asks for one.
 *
 * ````markdown
 * ```notation
 * 3/4 | E4:q G4:q E4:q | D4:h.
 * ```
 *
 * ```notation rhythm
 * 4/4 | q q h | e e e e h
 * ```
 * ````
 *
 * It is no new syntax: any other Markdown tool shows the block as code. The
 * notation extension contributes this transformer to the core's Markdown
 * extension, ahead of the stock code block transformer, so an editor with
 * both reads the block as notation and writes it back as the same block. The
 * source is kept exactly as written, whether or not it parses. Typing the
 * opening fence and a space starts a block.
 *
 * It is exported from `@eventuras/scribo-notation/markdown` and not from the
 * root, so that the root needs no `@lexical/markdown`, the optional peer its
 * type comes from. The module loads nothing of that package when it runs.
 */
export const NOTATION_TRANSFORMER: MultilineElementTransformer = notationTransformer;
