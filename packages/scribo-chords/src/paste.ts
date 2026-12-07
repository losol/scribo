import {
  detectSongFormat,
  detectSongNotation,
  isAnnotation,
  parseChordPro,
  parseChordsOverLyrics,
  type Segment,
  type Song,
  type SongLine,
  type SongTextFormat,
  storedChordFromShown,
  toStoredChord,
  toStoredKey,
  transposeSong,
  type ViewSettings,
} from '@eventuras/scribo-music-core/song';
import { $findMatchingParent } from '@lexical/utils';
import {
  $addUpdateTag,
  $getSelection,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  $isRootNode,
  $isSelectionCapturedInDecoratorInput,
  isDOMNode,
  type LexicalNode,
  PASTE_TAG,
  type PasteCommandType,
  type RangeSelection,
} from 'lexical';
import {
  $createSongLineNode,
  $isSongLineNode,
  $isSongNode,
  $isSongSectionNode,
  type SongNode,
} from './nodes.js';
import { $createSongNodeFromSong, $getSongNodeOf, $isTabLine, $songPrefersFlats } from './songs.js';

/**
 * Where a paste at a point would put a song: into the song the point is in,
 * as a new song in the document, or nowhere, when the text is to be pasted as
 * text. A tab is kept as written, so a song pasted there is text; and only a
 * paragraph right in the document, or the document itself, takes a new song.
 * In a list, a quote, a heading or a code block a paste stays text.
 */
function $placeOf(node: LexicalNode): 'song' | 'document' | null {
  const song = $getSongNodeOf(node);
  if (song) {
    const block = $findMatchingParent(node, (candidate) => $isSongNode(candidate.getParent()));
    if ($isSongLineNode(block) && $isTabLine(block)) return null;
    if ($isSongSectionNode(block) && block.getKind() === 'tab') return null;
    return 'song';
  }
  if ($isRootNode(node)) return 'document';
  const block = $findMatchingParent(node, (candidate) => {
    return $isElementNode(candidate) && !candidate.isInline();
  });
  return $isParagraphNode(block) && $isRootNode(block.getParent()) ? 'document' : null;
}

/**
 * Moves a caret that stands between the blocks of the document, as it may
 * after the document was replaced, into a song right beside it: to the end of
 * the song before it, or else the start of the song after it. In a song
 * editor the paste then goes into the song, which keeps its title and facts.
 */
function $caretIntoSong(selection: RangeSelection): void {
  const { anchor } = selection;
  const root = anchor.getNode();
  if (!selection.isCollapsed() || anchor.type !== 'element' || !$isRootNode(root)) return;
  const before = root.getChildAtIndex(anchor.offset - 1);
  const after = root.getChildAtIndex(anchor.offset);
  if ($isSongNode(before)) before.selectEnd();
  else if ($isSongNode(after)) after.selectStart();
}

/**
 * The plain text of a paste, or null when there is none to read. A copy from
 * a Lexical editor carries its nodes, chords and all, and Lexical pastes those
 * itself.
 */
function textOf(event: PasteCommandType): string | null {
  const data = 'clipboardData' in event ? event.clipboardData : null;
  if (!data) return null;
  if (data.getData('application/x-lexical-editor') !== '') return null;
  return data.getData('text/plain');
}

/**
 * A line of a pasted song with its chords as they are to be stored.
 * `toStored` gives a chord as stored, or null when it is no chord. What is no
 * chord is kept as written in chords over lyrics, where every chord passed as
 * one (`N.C.` among them); in ChordPro it is text in brackets, as `[sic]`, and
 * the editor keeps such brackets as text.
 */
function storedLine(
  line: SongLine,
  toStored: (chord: string) => string | null,
  format: SongTextFormat
): SongLine {
  const out: Segment[] = [];
  for (const segment of line) {
    if (segment.chord === undefined || isAnnotation(segment.chord)) {
      out.push({ ...segment });
      continue;
    }
    const stored = toStored(segment.chord);
    if (stored !== null || format === 'chords-over-lyrics') {
      out.push({ chord: stored ?? segment.chord, text: segment.text });
      continue;
    }
    const text = `[${segment.chord}]${segment.text}`;
    const previous = out.at(-1);
    if (previous) previous.text += text;
    else out.push({ text });
  }
  return out;
}

function storedSong(
  song: Song,
  toStored: (chord: string) => string | null,
  format: SongTextFormat
): Song {
  return {
    ...song,
    sections: song.sections.map((section) => ({
      ...section,
      lines:
        section.kind === 'tab'
          ? section.lines
          : section.lines.map((line) => storedLine(line, toStored, format)),
    })),
  };
}

/**
 * Puts blocks at the selection: after a section heading the caret is in, at
 * the caret among the blocks of a song or the document, or else into the
 * line or paragraph of the caret, which is split there. A half of it that is
 * left empty goes. The caret ends after what was pasted.
 */
function $insertBlocks(blocks: LexicalNode[], selection: RangeSelection): void {
  const anchor = selection.anchor.getNode();
  const [first, ...others] = blocks;
  if (!first) return;
  // The half of a split line or paragraph after the caret.
  let rest: LexicalNode | null = null;
  let before: LexicalNode | null = null;

  const heading = $findMatchingParent(anchor, $isSongSectionNode);
  if (heading) {
    // Before a heading the caret stands at the start of, else after it, so
    // the lines that are pasted are the lines of its section.
    const atStart =
      selection.anchor.offset === 0 &&
      !heading.isEmpty() &&
      (anchor.is(heading) || anchor.is(heading.getFirstDescendant()));
    if (atStart) heading.insertBefore(first);
    else heading.insertAfter(first);
  } else if (selection.anchor.type === 'element' && ($isSongNode(anchor) || $isRootNode(anchor))) {
    const next = anchor.getChildAtIndex(selection.anchor.offset);
    if (next) next.insertBefore(first);
    else anchor.append(first);
  } else {
    rest = selection.insertParagraph();
    before = rest?.getPreviousSibling() ?? null;
    if (!rest || !before) return;
    before.insertAfter(first);
  }

  let last = first;
  for (const block of others) {
    last.insertAfter(block);
    last = block;
  }
  if ($isElementNode(before) && before.getTextContentSize() === 0) before.remove();
  if (rest && rest.getTextContentSize() === 0) {
    rest.remove();
    rest = null;
  }
  if ($isElementNode(rest)) rest.selectStart();
  else if ($isElementNode(last)) last.selectEnd();
}

/** Pastes a song into the song the selection is in, as lines and section headings. */
function $pasteIntoSong(
  parsed: Song,
  format: SongTextFormat,
  view: ViewSettings,
  song: SongNode,
  selection: RangeSelection
): void {
  // Read as a typed chord is: as it is shown, in the notation of the text when
  // it tells one, else in the view's. The title and the facts are not read:
  // the song keeps its own.
  const read: ViewSettings = { ...view, notation: detectSongNotation(parsed) ?? view.notation };
  const preferFlats = $songPrefersFlats(song);
  const stored = storedSong(
    parsed,
    (chord) => storedChordFromShown(chord, read, { preferFlats }),
    format
  );
  // The blocks of a song made as an import makes one, moved out of it into this one.
  const blocks = $createSongNodeFromSong({ title: '', meta: {}, sections: stored.sections });
  $insertBlocks(blocks.getChildren(), selection);
}

/** Pastes a song outside any song, as a new song with the title and facts of the text. */
function $pasteNewSong(
  parsed: Song,
  format: SongTextFormat,
  view: ViewSettings,
  selection: RangeSelection
): void {
  const notation = detectSongNotation(parsed) ?? view.notation;
  let song = storedSong(parsed, (chord) => toStoredChord(chord, notation), format);
  const key = song.meta.key ? toStoredKey(song.meta.key, notation) : null;
  if (key) song = { ...song, meta: { ...song.meta, key } };
  // Shown under the view, as the songs beside it: what was pasted is what is seen.
  const shift = view.transpose - view.capo;
  if (shift !== 0) song = transposeSong(song, -shift);
  const node = $createSongNodeFromSong(song);
  if (node.isEmpty()) node.append($createSongLineNode());
  $insertBlocks([node], selection);
}

/**
 * Pastes plain text that reads as a song (see `detectSongFormat` of
 * `@eventuras/scribo-music-core/song`) as song nodes: into the song at the
 * selection, as its lines and section headings, or as a new song in a
 * paragraph outside any. For the paste command; returns whether it pasted, and
 * false for text that is no song, which is then pasted as text.
 *
 * It is one update, tagged as a paste, so one step of the history.
 */
export function $pasteSong(event: PasteCommandType, view: ViewSettings): boolean {
  // Into a field of a decorator, such as a chord being edited, a paste is the field's.
  if (isDOMNode(event.target) && $isSelectionCapturedInDecoratorInput(event.target)) return false;
  const text = textOf(event);
  const format = text ? detectSongFormat(text) : null;
  if (!text || !format) return false;
  const caret = $getSelection();
  if (!$isRangeSelection(caret)) return false;
  $caretIntoSong(caret);
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const anchor = selection.anchor.getNode();
  const focus = selection.focus.getNode();
  const place = $placeOf(anchor);
  if (place === null || $placeOf(focus) !== place) return false;
  const song = $getSongNodeOf(anchor);
  if (song?.getKey() !== $getSongNodeOf(focus)?.getKey()) return false;

  event.preventDefault();
  $addUpdateTag(PASTE_TAG);
  if (!selection.isCollapsed()) selection.removeText();
  const parsed = format === 'chordpro' ? parseChordPro(text) : parseChordsOverLyrics(text);
  if (song?.isAttached()) $pasteIntoSong(parsed, format, view, song, selection);
  else $pasteNewSong(parsed, format, view, selection);
  return true;
}
