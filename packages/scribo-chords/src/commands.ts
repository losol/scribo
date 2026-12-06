import { toolbarItem } from '@eventuras/scribo-core';
import {
  type SectionKind,
  type Song,
  storedChordFromShown,
  type ViewSettings,
} from '@eventuras/scribo-music-core/song';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  createCommand,
  type ElementNode,
  type LexicalCommand,
  type LexicalNode,
  type NodeKey,
  type PointType,
} from 'lexical';
import {
  $createChordNode,
  $createSongLineNode,
  $createSongSectionNode,
  $isChordNode,
  $isSongLineNode,
  $isSongNode,
  $isSongSectionNode,
  type SongLineNode,
  type SongNode,
} from './nodes.js';
import {
  $createSongNodeFromSong,
  $getSelectedSongNode,
  $getSongNodeOf,
  $isTabLine,
  $songPrefersFlats,
} from './songs.js';

/** A kind of section that has a heading; `other` is text outside any. */
export type NamedSectionKind = Exclude<SectionKind, 'other'>;

/** The words used for the headings of new sections. */
export type SectionLabels = Record<NamedSectionKind, string>;

export const DEFAULT_SECTION_LABELS: SectionLabels = {
  verse: 'Verse',
  chorus: 'Chorus',
  bridge: 'Bridge',
  tab: 'Tab',
};

/**
 * Inserts a chord at the selection, in a song line. The payload is the chord
 * as it is typed and shown under the editor's view settings: with the view's
 * notation and at the shown pitch. From a section heading the chord goes to
 * the start of the line below it.
 */
export const INSERT_CHORD_COMMAND: LexicalCommand<string> = createCommand(
  'SCRIBO_INSERT_CHORD_COMMAND'
);

/**
 * Starts a chord at the selection by typing its opening bracket; the chord is
 * made when its closing bracket is typed.
 */
export const START_CHORD_COMMAND: LexicalCommand<void> = createCommand(
  'SCRIBO_START_CHORD_COMMAND'
);

/**
 * Inserts a section heading and an empty line after the block the selection
 * is in, in a song. The heading is numbered among the song's sections of its
 * kind: `Verse 2`.
 */
export const INSERT_SONG_SECTION_COMMAND: LexicalCommand<NamedSectionKind> = createCommand(
  'SCRIBO_INSERT_SONG_SECTION_COMMAND'
);

/**
 * Inserts a song after the top-level block the selection is in: the song of
 * the payload, or a new one with an empty first verse.
 */
export const INSERT_SONG_COMMAND: LexicalCommand<Song | undefined> = createCommand(
  'SCRIBO_INSERT_SONG_COMMAND'
);

/* ------------------------------------------------------------- selection */

/** The song line the selection starts in, or null. */
export function $getSelectedSongLine(): SongLineNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  return $findMatchingParent(selection.anchor.getNode(), $isSongLineNode);
}

/** The song line the selection starts in, if it takes chords: not one of a tab. */
function $getSelectedChordLine(): SongLineNode | null {
  const line = $getSelectedSongLine();
  return line && !$isTabLine(line) ? line : null;
}

/** Whether the selection starts in a song. */
export const $isSongSelected = (): boolean => $getSelectedSongNode() !== null;

/** The block of a song (a section heading or a line) the selection starts in. */
function $getSelectedSongBlock(): LexicalNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  return $findMatchingParent(selection.anchor.getNode(), (node) => $isSongNode(node.getParent()));
}

/* ----------------------------------------------------------------- chords */

/**
 * A chord typed while a song is shown under `view`, as it is stored. The shift
 * of the view is undone with the spelling of the song. Null when the text is
 * no chord.
 */
export function $storedChord(
  typed: string,
  view: ViewSettings,
  song: SongNode | null
): string | null {
  return storedChordFromShown(typed, view, { preferFlats: $songPrefersFlats(song) });
}

/** Does {@link INSERT_CHORD_COMMAND}. Returns whether a chord was inserted. */
export function $insertChord(typed: string, view: ViewSettings): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const anchor = selection.anchor.getNode();
  if (!$findMatchingParent(anchor, $isSongLineNode)) {
    // A chord belongs in a line: from a section heading, go to the line below.
    const line = $findMatchingParent(anchor, $isSongSectionNode)?.getNextSibling();
    if (!$isSongLineNode(line) || $isTabLine(line)) return false;
    line.selectStart();
  }
  // Not in a tab, whose text is kept as written.
  const line = $getSelectedChordLine();
  const stored = line ? $storedChord(typed.trim(), view, $getSongNodeOf(line)) : null;
  if (stored === null) return false;
  $getSelection()?.insertNodes([$createChordNode(stored)]);
  return true;
}

/** Does {@link START_CHORD_COMMAND}. */
export function $startChord(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !$getSelectedChordLine()) return false;
  selection.insertText('[');
  return true;
}

/**
 * Sets a chord to what was typed over it under `view`, as the chord chip does.
 * Empty text removes the chord; text that is no chord leaves it as it is.
 */
export function $retypeChord(nodeKey: NodeKey, typed: string, view: ViewSettings): void {
  const node = $getNodeByKey(nodeKey);
  if (!$isChordNode(node)) return;
  const text = typed.trim();
  if (text === '') {
    node.remove();
    return;
  }
  const stored = text.startsWith('*') ? text : $storedChord(text, view, $getSongNodeOf(node));
  if (stored !== null && stored !== '*' && stored !== node.getSymbol()) node.setSymbol(stored);
}

/* --------------------------------------------------------------- sections */

/** The heading of the next section of a kind in a song: `Verse 2`, `Chorus`. */
export function $nextSectionLabel(
  song: SongNode,
  kind: NamedSectionKind,
  labels: SectionLabels
): string {
  const count =
    song.getChildren().filter((child) => $isSongSectionNode(child) && child.getKind() === kind)
      .length + 1;
  // Verses are always numbered; the others from the second one.
  return kind === 'verse' || count > 1 ? `${labels[kind]} ${count}` : labels[kind];
}

/** Does {@link INSERT_SONG_SECTION_COMMAND}. Returns whether a section was inserted. */
export function $insertSongSection(kind: NamedSectionKind, labels: SectionLabels): boolean {
  const block = $getSelectedSongBlock();
  const song = block ? $getSongNodeOf(block) : null;
  if (!block || !song) return false;
  const section = $createSongSectionNode(kind);
  section.append($createTextNode($nextSectionLabel(song, kind, labels)));
  const line = $createSongLineNode();
  block.insertAfter(section);
  section.insertAfter(line);
  line.selectStart();
  return true;
}

/* ------------------------------------------------------------------ songs */

/** A new song for a document: one verse with an empty line. */
export function $createEmptySongNode(labels: SectionLabels): SongNode {
  return $createSongNodeFromSong({
    title: '',
    meta: {},
    sections: [{ kind: 'verse', label: `${labels.verse} 1`, lines: [[]] }],
  });
}

/** Does {@link INSERT_SONG_COMMAND}. Returns whether a song was inserted. */
export function $insertSong(song: Song | undefined, labels: SectionLabels): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const node = song ? $createSongNodeFromSong(song) : $createEmptySongNode(labels);
  if (node.isEmpty()) node.append($createSongLineNode());

  const anchor = selection.anchor.getNode();
  if ($isRootOrShadowRoot(anchor)) {
    // The offset counts the blocks before the caret: the song goes before
    // the block at the offset, and last when there is none.
    const next = anchor.getChildAtIndex(selection.anchor.offset);
    if (next) next.insertBefore(node);
    else anchor.append(node);
  } else {
    const topLevel =
      $findMatchingParent(anchor, (candidate) => {
        const parent = candidate.getParent();
        return parent !== null && $isRootOrShadowRoot(parent);
      }) ?? anchor;
    // An empty paragraph gives its place to the song.
    if (topLevel.getType() === 'paragraph' && topLevel.getTextContentSize() === 0) {
      topLevel.replace(node);
    } else {
      topLevel.insertAfter(node);
    }
  }
  const firstLine = node.getChildren().find($isSongLineNode);
  (firstLine ?? node).selectStart();
  return true;
}

/** Whether a point stands at the very end, or the very start, of a block. */
function $isAtEdge(point: PointType, block: ElementNode, end: boolean): boolean {
  if (point.key === block.getKey()) {
    return point.offset === (end ? block.getChildrenSize() : 0);
  }
  const leaf = end ? block.getLastDescendant() : block.getFirstDescendant();
  if (!$isTextNode(leaf) || point.key !== leaf.getKey()) return false;
  return point.offset === (end ? leaf.getTextContentSize() : 0);
}

/**
 * Leaves a song with the arrow keys when it is the first or last block of its
 * parent, where the caret has nowhere to go: at the very end of the song the
 * down arrow adds a paragraph after it, and at the very start the up arrow
 * adds one before it. Returns whether it did.
 */
export function $escapeSong(direction: 'up' | 'down'): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const block = $getSelectedSongBlock();
  const song = block ? $getSongNodeOf(block) : null;
  if (!block || !song) return false;
  const down = direction === 'down';
  if ((down ? song.getNextSibling() : song.getPreviousSibling()) !== null) return false;
  if ((down ? block.getNextSibling() : block.getPreviousSibling()) !== null) return false;

  // Only from the very edge: elsewhere the arrow moves inside the block.
  if (!$isElementNode(block) || !$isAtEdge(selection.anchor, block, down)) return false;

  const paragraph = $createParagraphNode();
  if (down) song.insertAfter(paragraph);
  else song.insertBefore(paragraph);
  paragraph.select();
  return true;
}

/* ---------------------------------------------------------------- toolbar */

export const SONG_ITEM = toolbarItem({
  id: 'song',
  group: 'insert',
  label: 'Song',
  icon: 'song',
  command: INSERT_SONG_COMMAND,
  // A song does not go inside a song.
  $isEnabled: () => !$isSongSelected(),
});

export const CHORD_ITEM = toolbarItem({
  id: 'chord',
  group: 'song',
  order: 0,
  label: 'Chord',
  icon: 'chord',
  command: START_CHORD_COMMAND,
  $isEnabled: () => $getSelectedChordLine() !== null,
});

export const VERSE_ITEM = toolbarItem({
  id: 'verse',
  group: 'song',
  order: 10,
  label: 'Verse',
  icon: 'verse',
  command: INSERT_SONG_SECTION_COMMAND,
  payload: 'verse',
  $isEnabled: $isSongSelected,
});

export const CHORUS_ITEM = toolbarItem({
  id: 'chorus',
  group: 'song',
  order: 20,
  label: 'Chorus',
  icon: 'chorus',
  command: INSERT_SONG_SECTION_COMMAND,
  payload: 'chorus',
  $isEnabled: $isSongSelected,
});

export const BRIDGE_ITEM = toolbarItem({
  id: 'bridge',
  group: 'song',
  order: 30,
  label: 'Bridge',
  icon: 'bridge',
  command: INSERT_SONG_SECTION_COMMAND,
  payload: 'bridge',
  $isEnabled: $isSongSelected,
});
