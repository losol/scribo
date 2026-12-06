import {
  hasMoreFlats,
  isKey,
  preferFlatsFor,
  type Segment,
  type Song,
  type SongLine,
  type SongMeta,
  type SongSection,
} from '@eventuras/scribo-music-core/song';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createTextNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  type LexicalEditor,
  type LexicalNode,
} from 'lexical';
import { $createLiteralTextNode } from './literal.js';
import {
  $createChordNode,
  $createSongLineNode,
  $createSongNode,
  $createSongSectionNode,
  $isChordNode,
  $isSongLineNode,
  $isSongNode,
  $isSongSectionNode,
  type SongLineNode,
  type SongNode,
} from './nodes.js';
import { literalParts, needsHeading } from './serialized.js';

/**
 * Fills a song line node with the chords and text of a line. Brackets in the
 * text are literal, as `\[Am\]` in ChordPro: each run of them is a text node
 * of its own, marked so that typing in the line does not make chords of them.
 * A `verbatim` line, one of a tab, is one plain text node.
 */
export function $appendSongLine(
  node: SongLineNode,
  line: SongLine,
  verbatim = false
): SongLineNode {
  for (const segment of line) {
    if (segment.chord !== undefined) node.append($createChordNode(segment.chord));
    if (verbatim) {
      if (segment.text !== '') node.append($createTextNode(segment.text));
      continue;
    }
    for (const part of literalParts(segment.text)) {
      node.append(part.literal ? $createLiteralTextNode(part.text) : $createTextNode(part.text));
    }
  }
  return node;
}

/** A song as a song node with its sections and lines, not yet in the document. */
export function $createSongNodeFromSong(song: Song): SongNode {
  const node = $createSongNode(song.title, song.meta);
  song.sections.forEach((section, index) => {
    if (needsHeading(section, index)) {
      const heading = $createSongSectionNode(section.kind);
      if (section.label) heading.append($createTextNode(section.label));
      node.append(heading);
    }
    for (const line of section.lines) {
      node.append($appendSongLine($createSongLineNode(), line, section.kind === 'tab'));
    }
  });
  return node;
}

function $lineOf(node: SongLineNode): SongLine {
  const segments: Segment[] = [];
  let current: Segment = { text: '' };
  for (const child of node.getChildren()) {
    if ($isChordNode(child)) {
      if (current.chord !== undefined || current.text !== '') segments.push(current);
      current = { chord: child.getSymbol(), text: '' };
    } else {
      current.text += child.getTextContent().replace(/\n/g, ' ');
    }
  }
  if (current.chord !== undefined || current.text !== '') segments.push(current);
  return segments;
}

/**
 * The song of a song node. The flat section and line blocks are grouped into
 * sections, and text formats are dropped.
 */
export function $getSongFromNode(node: SongNode): Song {
  const sections: SongSection[] = [];
  let current: SongSection | null = null;
  for (const child of node.getChildren()) {
    if ($isSongSectionNode(child)) {
      const label = child.getTextContent().trim();
      current = { kind: child.getKind(), lines: [], ...(label ? { label } : {}) };
      sections.push(current);
    } else if ($isSongLineNode(child)) {
      if (!current) {
        current = { kind: 'other', lines: [] };
        sections.push(current);
      }
      current.lines.push($lineOf(child));
    }
  }
  return { title: node.getTitle(), meta: { ...node.getMeta() }, sections };
}

function $collectSongNodes(node: LexicalNode, found: SongNode[]): SongNode[] {
  if ($isSongNode(node)) found.push(node);
  else if ($isElementNode(node)) {
    for (const child of node.getChildren()) $collectSongNodes(child, found);
  }
  return found;
}

/** Every song node of the document, in order. */
export function $getSongNodes(): SongNode[] {
  return $collectSongNodes($getRoot(), []);
}

/**
 * Whether a line belongs to a tab section: the nearest section heading above
 * it is one of a tab. The text of a tab is kept verbatim, brackets and all,
 * so such a line holds no chords.
 */
export function $isTabLine(line: SongLineNode): boolean {
  for (let node = line.getPreviousSibling(); node; node = node.getPreviousSibling()) {
    if ($isSongSectionNode(node)) return node.getKind() === 'tab';
  }
  return false;
}

/** The song node a node is in, or the node itself when it is one. */
export function $getSongNodeOf(node: LexicalNode): SongNode | null {
  return $findMatchingParent(node, $isSongNode);
}

/** The song node the selection starts in, or null outside a song. */
export function $getSelectedSongNode(): SongNode | null {
  const selection = $getSelection();
  return $isRangeSelection(selection) ? $getSongNodeOf(selection.anchor.getNode()) : null;
}

/** The first song of the document, or null when it has none. */
export function $getSong(): Song | null {
  const node = $getSongNodes()[0];
  return node ? $getSongFromNode(node) : null;
}

/** Every song of the document, in order. */
export function $getSongs(): Song[] {
  return $getSongNodes().map($getSongFromNode);
}

/** Replaces the whole document with one song. Call it inside an editor update. */
export function $setSong(song: Song): SongNode {
  const node = $createSongNodeFromSong(song);
  if (node.isEmpty()) node.append($createSongLineNode());
  $getRoot().clear().append(node);
  return node;
}

/** The first song of the editor's document, or null when it has none. */
export function getSong(editor: LexicalEditor): Song | null {
  return editor.getEditorState().read($getSong, { editor });
}

/** Replaces the editor's whole document with one song. */
export function setSong(editor: LexicalEditor, song: Song): void {
  editor.update(
    () => {
      $setSong(song);
    },
    { discrete: true }
  );
}

/**
 * A change to a song's title and facts. What is left out, or given as
 * undefined, stays as it is; a fact given as `null` is removed.
 */
export type SongMetaPatch = { title?: string | undefined } & {
  [Fact in keyof SongMeta]?: SongMeta[Fact] | null | undefined;
};

/**
 * Sets the title and facts of a song node: of the one given, or else of the
 * first song of the document. Returns whether there was a song to set them
 * on. Call it inside an editor update.
 *
 * Facts are stored as they are given. A key goes through `toStoredKey` first,
 * so that it is stored in English names like the chords.
 */
export function $setSongMeta(patch: SongMetaPatch, node?: SongNode | null): boolean {
  const song = node ?? $getSongNodes()[0];
  if (!song) return false;
  const { title, ...facts } = patch;
  if (title !== undefined && title !== song.getTitle()) song.setTitle(title);
  const meta: Record<string, unknown> = { ...song.getMeta() };
  let changed = false;
  for (const [name, value] of Object.entries(facts)) {
    if (value === undefined || (value === null ? !(name in meta) : meta[name] === value)) continue;
    if (value === null) delete meta[name];
    else meta[name] = value;
    changed = true;
  }
  if (changed) song.setMeta(meta as SongMeta);
  return true;
}

/**
 * Sets the title and facts of the first song of the editor's document, as one
 * step of the history. Returns whether the document has a song.
 *
 * ```ts
 * setSongMeta(editor, { title: 'Morning shift' });
 * setSongMeta(editor, { key: toStoredKey(typed, view.notation) ?? undefined, capo: null });
 * ```
 */
export function setSongMeta(editor: LexicalEditor, patch: SongMetaPatch): boolean {
  let found = false;
  editor.update(
    () => {
      found = $setSongMeta(patch);
    },
    { discrete: true }
  );
  return found;
}

/** The stored chord symbols of a song node, in order, annotations included. */
export function $getChordSymbols(song: SongNode): string[] {
  const symbols: string[] = [];
  for (const line of song.getChildren()) {
    if (!$isSongLineNode(line)) continue;
    for (const child of line.getChildren()) {
      if ($isChordNode(child)) symbols.push(child.getSymbol());
    }
  }
  return symbols;
}

/**
 * Whether the chords of a song are spelled with flats when the song is moved
 * by `shift` semitones: by its key, or without one by whether its chords have
 * more flats than sharps. False outside a song.
 */
export function $songPrefersFlats(song: SongNode | null, shift = 0): boolean {
  if (!song) return false;
  const key = song.getMeta().key;
  if (key && isKey(key)) return preferFlatsFor(key, shift);
  return hasMoreFlats($getChordSymbols(song));
}
