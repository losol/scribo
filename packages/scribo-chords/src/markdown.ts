// Type-only: this module does not load @lexical/markdown.
import type { MultilineElementTransformer } from '@lexical/markdown';
import type { ElementNode } from 'lexical';
import {
  $createSongLineNode,
  $createSongNode,
  $isSongNode,
  ChordNode,
  SongLineNode,
  SongNode,
  SongSectionNode,
} from './nodes';
import { formatSongMarkdown, parseChordPro } from './song';
import { $createSongNodeFromSong, $getSongFromNode } from './songs';

const FENCE_START = /^[ \t]*(`{3,})chordpro(?![\w-])[ \t]?/i;
const FENCE_END = /^[ \t]*`{3,}[ \t]*$/;

function $appendSong(parent: ElementNode, chordPro: string): void {
  const node = $createSongNodeFromSong(parseChordPro(chordPro));
  if (node.isEmpty()) node.append($createSongLineNode());
  parent.append(node);
}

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
 */
export const CHORDPRO_TRANSFORMER: MultilineElementTransformer = {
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
