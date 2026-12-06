import type { ViewKind } from '@eventuras/scribo-music-core/score';
import { $getEditor, type ElementNode, type Klass, type LexicalNode } from 'lexical';
import { $replaceWithNotation, DEFAULT_NOTATION_SOURCE } from './commands.js';
import { getDefaultNotationSource, openNotationSource } from './editing.js';
import { $createNotationNode, $isNotationNode, NotationNode } from './nodes.js';

/**
 * The opening fence: three or more backticks, the word `notation`, and a view
 * if the block asks for one. Nothing else may follow, so a fence such as
 * ` ```notation-old ` or ` ```notation foo ` stays a code block.
 */
const FENCE_START = /^[ \t]*(`{3,})notation(?:[ \t]+(rhythm|staff))?[ \t]*$/;
/** The closing fence of the stock code block transformer, for the shape only. */
const FENCE_END = /^[ \t]*`{3,}[ \t]*$/;

/**
 * The fence to write a source in: three backticks, or one more than the
 * longest line of backticks alone in the source, so the source cannot close
 * its own block. A source that parses has no backticks; one with a mistake in
 * it might. Whitespace of any kind after the backticks, a `\r` of a Windows
 * line end among it, does not stop a line from being a fence: Lexical's import
 * trims it before it looks for the end of a block.
 */
function fenceFor(source: string): string {
  let longest = 0;
  for (const line of source.split('\n')) {
    const match = /^[ \t]*(`+)\s*$/.exec(line);
    if (match?.[1]) longest = Math.max(longest, match[1].length);
  }
  return '`'.repeat(Math.max(3, longest + 1));
}

/** A notation block as Markdown: the fence, the view if it has one, the source as it is. */
export function formatNotationMarkdown(source: string, view: ViewKind | null = null): string {
  const fence = fenceFor(source);
  const info = view ? `notation ${view}` : 'notation';
  return source === '' ? `${fence}${info}\n${fence}` : `${fence}${info}\n${source}\n${fence}`;
}

/**
 * The shape of the transformer, a multiline element transformer of
 * `@lexical/markdown`, written out here. Markdown is an optional peer, and
 * the root entry reaches this module: naming the type of `@lexical/markdown`
 * would make every app that compiles against the root need that package.
 * `./markdown` gives the same object under the real type, which also checks
 * that the two agree.
 */
export interface NotationTransformer {
  type: 'multiline-element';
  dependencies: Klass<LexicalNode>[];
  regExpStart: RegExp;
  regExpEnd: { optional: true; regExp: RegExp };
  export: (node: LexicalNode) => string | null;
  handleImportAfterStartMatch: (args: {
    lines: string[];
    rootNode: ElementNode;
    startLineIndex: number;
    startMatch: RegExpMatchArray;
  }) => [boolean, number];
  replace: (
    parentNode: ElementNode,
    children: LexicalNode[] | null,
    startMatch: string[],
    endMatch: string[] | null,
    linesInBetween: string[] | null,
    isImport: boolean
  ) => boolean;
}

/** The transformer of a notation block in Markdown; see `NOTATION_TRANSFORMER` in `./markdown`. */
export const notationTransformer: NotationTransformer = {
  type: 'multiline-element',
  dependencies: [NotationNode],
  regExpStart: FENCE_START,
  regExpEnd: { optional: true, regExp: FENCE_END },

  export: (node) =>
    $isNotationNode(node) ? formatNotationMarkdown(node.getSource(), node.getView()) : null,

  // The import is done here and not in `replace`, to take the lines between
  // the fences exactly as they are, up to a closing fence at least as long as
  // the opening one.
  handleImportAfterStartMatch: ({ lines, rootNode, startLineIndex, startMatch }) => {
    const fenceLength = (startMatch[1] ?? '```').length;
    const view = (startMatch[2] as ViewKind | undefined) ?? null;
    const closing = new RegExp(`^[ \\t]*\`{${fenceLength},}[ \\t]*$`);
    let end = startLineIndex + 1;
    while (end < lines.length && !closing.test(lines[end] ?? '')) end++;
    rootNode.append($createNotationNode(lines.slice(startLineIndex + 1, end).join('\n'), view));
    // An unclosed block runs to the end of the text.
    return [true, Math.min(end, lines.length - 1)];
  },

  replace: (parentNode, _children, startMatch, _endMatch, linesInBetween, isImport) => {
    const view = (startMatch[2] as ViewKind | undefined) ?? null;
    if (isImport) {
      parentNode.append($createNotationNode((linesInBetween ?? []).join('\n'), view));
      return true;
    }
    // Typed as a shortcut: the paragraph becomes a block with the default
    // source, opened to be edited.
    const editor = $getEditor();
    const node = $replaceWithNotation(
      parentNode,
      getDefaultNotationSource(editor) ?? DEFAULT_NOTATION_SOURCE
    );
    if (view) node.setView(view);
    openNotationSource(editor, node.getKey());
    return true;
  },
};
