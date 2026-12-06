import { formatSongMarkdown, parseChordPro } from '@eventuras/scribo-music-core/song';
import type { ElementNode, Klass, LexicalNode } from 'lexical';
import {
  $createSongLineNode,
  $createSongNode,
  $isSongNode,
  ChordNode,
  SongLineNode,
  SongNode,
  SongSectionNode,
} from './nodes.js';
import { $createSongNodeFromSong, $getSongFromNode } from './songs.js';

const FENCE_START = /^[ \t]*(`{3,})chordpro(?![\w-])[ \t]?/i;
const FENCE_END = /^[ \t]*`{3,}[ \t]*$/;

function $appendSong(parent: ElementNode, chordPro: string): void {
  const node = $createSongNodeFromSong(parseChordPro(chordPro));
  if (node.isEmpty()) node.append($createSongLineNode());
  parent.append(node);
}

/**
 * The shape of the transformer, a multiline element transformer of
 * `@lexical/markdown`, written out here. Markdown is an optional peer, and
 * the root entry reaches this module: naming the type of `@lexical/markdown`
 * would make every app that compiles against the root need that package.
 * `./markdown` gives the same object under the real type, which also checks
 * that the two agree.
 */
export interface ChordProTransformer {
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

/** The transformer of a song in Markdown; see `CHORDPRO_TRANSFORMER` in `./markdown`. */
export const chordProTransformer: ChordProTransformer = {
  type: 'multiline-element',
  dependencies: [SongNode, SongSectionNode, SongLineNode, ChordNode],
  regExpStart: FENCE_START,
  regExpEnd: { optional: true, regExp: FENCE_END },

  export: (node) => ($isSongNode(node) ? formatSongMarkdown($getSongFromNode(node)) : null),

  // The import is done here and not in `replace`, to take the lines between
  // the fences as they are, up to a closing fence as long as the opening one.
  handleImportAfterStartMatch: ({ lines, rootNode, startLineIndex, startMatch }) => {
    const fenceLength = (startMatch[1] ?? '```').length;
    const closing = new RegExp(`^[ \\t]*\`{${fenceLength},}[ \\t]*$`);
    let end = startLineIndex + 1;
    while (end < lines.length && !closing.test(lines[end] ?? '')) end++;
    $appendSong(rootNode, lines.slice(startLineIndex + 1, end).join('\n'));
    // An unclosed block runs to the end of the text.
    return [true, Math.min(end, lines.length - 1)];
  },

  replace: (parentNode, _children, _startMatch, _endMatch, linesInBetween, isImport) => {
    if (isImport) {
      $appendSong(parentNode, (linesInBetween ?? []).join('\n'));
      return true;
    }
    // Typed as a shortcut: the paragraph becomes an empty song.
    const line = $createSongLineNode();
    parentNode.replace($createSongNode().append(line));
    line.select(0, 0);
    return true;
  },
};
