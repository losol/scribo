import type { MultilineElementTransformer } from '@lexical/markdown';
import { chordProTransformer } from './chordpro-transformer.js';

/**
 * A song in Markdown: a fenced code block with the language `chordpro`,
 * holding the song as ChordPro.
 *
 * ````markdown
 * ```chordpro
 * {title: Kaiavisa}
 * [Am]Kaffen [G]damper
 * ```
 * ````
 *
 * It is no new syntax: any other Markdown tool shows the block as code. The
 * chords extension contributes this transformer to the core's Markdown
 * extension, ahead of the stock code block transformer, so an editor with
 * both reads the block as a song and writes a song back as the block.
 * Typing the opening fence and a space starts an empty song.
 *
 * It is exported from `@eventuras/scribo-chords/markdown` and not from the
 * root, so that the root needs no `@lexical/markdown`, the optional peer its
 * type comes from. The module loads nothing of that package when it runs.
 */
export const CHORDPRO_TRANSFORMER: MultilineElementTransformer = chordProTransformer;
