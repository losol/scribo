import type {
  SectionKind,
  Segment,
  Song,
  SongLine,
  SongMeta,
  SongSection,
} from '@eventuras/scribo-music-core/song';
import type {
  SerializedEditorState,
  SerializedElementNode,
  SerializedLexicalNode,
  SerializedTextNode,
} from 'lexical';
import type {
  SerializedChordNode,
  SerializedSongNode,
  SerializedSongSectionNode,
} from './nodes.js';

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

/**
 * The blocks of a stored node that can be read. A stored document is JSON
 * from outside: it may be damaged or edited by hand, so nothing about its
 * shape is taken on trust. What is no node is passed over.
 */
function childrenOf(node: unknown): Node[] {
  const children = isNode(node) ? node.children : undefined;
  return Array.isArray(children) ? children.filter(isNode) : [];
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A stored value as text: a string, a number or a boolean. Anything else,
 * an object or an array, is no text; turning one into a string could throw.
 */
function scalar(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : '';
}

function plainText(node: Node): string {
  if (node.type === 'text') return scalar(node.text);
  if (node.type === 'linebreak') return ' ';
  if (node.type === 'chord') return `[${scalar(node.symbol)}]`;
  return childrenOf(node).map(plainText).join('');
}

function lineOf(node: Node): SongLine {
  const segments: Segment[] = [];
  let current: Segment = { text: '' };
  for (const child of childrenOf(node)) {
    if (child.type === 'chord') {
      if (current.chord !== undefined || current.text !== '') segments.push(current);
      current = { chord: scalar(child.symbol), text: '' };
    } else {
      current.text += plainText(child);
    }
  }
  if (current.chord !== undefined || current.text !== '') segments.push(current);
  return segments;
}

const KINDS: ReadonlySet<unknown> = new Set<SectionKind>([
  'verse',
  'chorus',
  'bridge',
  'tab',
  'other',
]);

/** The facts of a stored song that have the type they should; the rest is dropped. */
function metaOf(value: unknown): SongMeta {
  const meta: SongMeta = {};
  if (!isNode(value)) return meta;
  for (const name of ['artist', 'subtitle', 'key', 'time'] as const) {
    const fact = value[name];
    if (typeof fact === 'string') meta[name] = fact;
  }
  for (const name of ['capo', 'tempo'] as const) {
    const fact = value[name];
    if (typeof fact === 'number' && Number.isFinite(fact)) meta[name] = fact;
  }
  if (Array.isArray(value.extra)) {
    meta.extra = value.extra
      .filter(
        (pair): pair is [string, string] =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          typeof pair[0] === 'string' &&
          typeof pair[1] === 'string'
      )
      .map(([name, text]): [string, string] => [name, text]);
  }
  return meta;
}

/**
 * The song of a serialized song node. The flat section and line blocks are
 * grouped into sections; text formats are dropped and blocks of other types
 * are ignored.
 *
 * It never throws: of a damaged node it reads what it can. A block that is
 * no node is passed over, a fact of the wrong type is dropped and a section
 * of an unknown kind is `other`.
 */
export function songOfSerializedNode(node: SerializedLexicalNode): Song {
  const song: Node | null = isNode(node) ? node : null;
  const sections: SongSection[] = [];
  let current: SongSection | null = null;
  for (const child of childrenOf(song)) {
    if (child.type === 'song-section') {
      const label = plainText(child).trim();
      const kind = KINDS.has(child.kind) ? (child.kind as SectionKind) : 'other';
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
    title: typeof song?.title === 'string' ? song.title : '',
    meta: metaOf(song?.meta),
    sections,
  };
}

function songNodes(node: Node, found: Node[]): Node[] {
  if (node.type === 'song') found.push(node);
  else for (const child of childrenOf(node)) songNodes(child, found);
  return found;
}

/**
 * Every song in a serialized editor state, in document order. Empty for a
 * state that cannot be read: one that is no object, or has no root.
 */
export function songsOf(state: SerializedEditorState): Song[] {
  const root: unknown = isNode(state) ? state.root : null;
  return isNode(root) ? songNodes(root, []).map(songOfSerializedNode) : [];
}

/**
 * The first song in a serialized editor state, or null when it has none. It
 * never throws: a state that is damaged, or is no editor state at all, has
 * no song.
 */
export function songOf(state: SerializedEditorState): Song | null {
  return songsOf(state)[0] ?? null;
}
