import type {
  SerializedEditorState,
  SerializedElementNode,
  SerializedLexicalNode,
  SerializedTextNode,
} from 'lexical';
import type { SerializedChordNode, SerializedSongNode, SerializedSongSectionNode } from './nodes';
import type { Segment, Song, SongLine, SongSection } from './song';

/**
 * A song and the form the song nodes are stored in, the JSON of Lexical's
 * editor state, without building an editor. This module imports only types,
 * so it runs wherever JSON does.
 */

type Node = SerializedLexicalNode & { children?: Node[]; [key: string]: unknown };

const element = <T extends SerializedElementNode>(
  type: string,
  children: SerializedLexicalNode[],
  extra: object = {}
): T =>
  ({
    children,
    direction: null,
    format: '',
    indent: 0,
    type,
    version: 1,
    ...extra,
  }) as unknown as T;

/** The key of the mark of literal brackets in the state of a text node; see `./literal`. */
export const LITERAL_STATE_KEY = 'chordsLiteral';

export interface LiteralPart {
  text: string;
  /** Whether the part is a run of brackets, to be kept as text. */
  literal: boolean;
}

/**
 * Lyrics cut into plain text and runs of brackets: `Sing [Am] here` is
 * `Sing `, `[Am]` and ` here`. Brackets in a row are one run.
 */
export function literalParts(text: string): LiteralPart[] {
  const parts: LiteralPart[] = [];
  let from = 0;
  for (const match of text.matchAll(/(?:\[[^\][]+\])+/g)) {
    if (match.index > from) parts.push({ text: text.slice(from, match.index), literal: false });
    parts.push({ text: match[0], literal: true });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), literal: false });
  return parts;
}

const text = (content: string, literal = false): SerializedTextNode => ({
  // Brackets kept as text carry the mark an editor gives them; see `./literal`.
  ...(literal ? { $: { [LITERAL_STATE_KEY]: content } } : {}),
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: content,
  type: 'text',
  version: 1,
});

const chord = (symbol: string): SerializedChordNode => ({ type: 'chord', version: 1, symbol });

function serializedLine(line: SongLine, verbatim: boolean): SerializedElementNode {
  const children: SerializedLexicalNode[] = [];
  for (const segment of line) {
    if (segment.chord !== undefined) children.push(chord(segment.chord));
    if (verbatim) {
      if (segment.text !== '') children.push(text(segment.text));
      continue;
    }
    for (const part of literalParts(segment.text)) children.push(text(part.text, part.literal));
  }
  return element('song-line', children);
}

/**
 * Whether a section is stored with a heading block. Lines before the first
 * heading are a section of their own, so a song that opens with unlabelled
 * text outside any named section needs none for it.
 */
export function needsHeading(section: SongSection, index: number): boolean {
  return index > 0 || section.kind !== 'other' || Boolean(section.label);
}

/** A song as a serialized song node, the way an editor exports it. */
export function serializedSongNode(song: Song): SerializedSongNode {
  const children: SerializedLexicalNode[] = [];
  song.sections.forEach((section, index) => {
    if (needsHeading(section, index)) {
      children.push(
        element<SerializedSongSectionNode>(
          'song-section',
          section.label ? [text(section.label)] : [],
          { kind: section.kind }
        )
      );
    }
    for (const line of section.lines) children.push(serializedLine(line, section.kind === 'tab'));
  });
  return element<SerializedSongNode>('song', children, {
    title: song.title,
    meta: { ...song.meta },
  });
}

/** A song as a whole document: a serialized editor state holding one song node. */
export function stateOfSong(song: Song): SerializedEditorState {
  return {
    root: {
      children: [serializedSongNode(song)],
      direction: null,
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };
}

function plainText(node: Node): string {
  if (node.type === 'text') return String(node.text ?? '');
  if (node.type === 'linebreak') return ' ';
  if (node.type === 'chord') return `[${String(node.symbol ?? '')}]`;
  return (node.children ?? []).map(plainText).join('');
}

function lineOf(node: Node): SongLine {
  const segments: Segment[] = [];
  let current: Segment = { text: '' };
  for (const child of node.children ?? []) {
    if (child.type === 'chord') {
      if (current.chord !== undefined || current.text !== '') segments.push(current);
      current = { chord: String(child.symbol ?? ''), text: '' };
    } else {
      current.text += plainText(child);
    }
  }
  if (current.chord !== undefined || current.text !== '') segments.push(current);
  return segments;
}

/**
 * The song of a serialized song node. The flat section and line blocks are
 * grouped into sections; text formats are dropped and blocks of other types
 * are ignored.
 */
export function songOfSerializedNode(node: SerializedLexicalNode): Song {
  const song = node as Node;
  const sections: SongSection[] = [];
  let current: SongSection | null = null;
  for (const child of song.children ?? []) {
    if (child.type === 'song-section') {
      const label = plainText(child).trim();
      const kind = (child.kind as SongSection['kind'] | undefined) ?? 'other';
      current = { kind, lines: [], ...(label ? { label } : {}) };
      sections.push(current);
    } else if (child.type === 'song-line') {
      if (!current) {
        current = { kind: 'other', lines: [] };
        sections.push(current);
      }
      current.lines.push(lineOf(child));
    }
  }
  return {
    title: typeof song.title === 'string' ? song.title : '',
    meta: { ...((song.meta as Song['meta'] | undefined) ?? {}) },
    sections,
  };
}

function songNodes(node: Node, found: Node[]): Node[] {
  if (node.type === 'song') found.push(node);
  else for (const child of node.children ?? []) songNodes(child, found);
  return found;
}

/** Every song in a serialized editor state, in document order. */
export function songsOf(state: SerializedEditorState): Song[] {
  return songNodes(state.root as Node, []).map(songOfSerializedNode);
}

/** The first song in a serialized editor state, or null when it has none. */
export function songOf(state: SerializedEditorState): Song | null {
  return songsOf(state)[0] ?? null;
}
