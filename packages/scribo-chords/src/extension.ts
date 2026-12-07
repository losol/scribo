import {
  BaseExtension,
  MARKDOWN_EXTENSION_NAME,
  TOOLBAR_EXTENSION_NAME,
  type ToolbarExtension,
  toolbarItems,
} from '@eventuras/scribo-core';
import { DEFAULT_VIEW, type ViewSettings } from '@eventuras/scribo-music-core/song';
import {
  getExtensionDependencyFromEditor,
  type ReadonlySignal,
  type Signal,
  signal,
} from '@lexical/extension';
import {
  $createTextNode,
  $getSelection,
  $isElementNode,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_LOW,
  configExtension,
  declarePeerDependency,
  defineExtension,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  type LexicalEditor,
  type LexicalExtension,
  type LexicalNode,
  mergeRegister,
  type NodeKey,
  PASTE_COMMAND,
  RootNode,
  safeCast,
  TextNode,
} from 'lexical';
import { $transformChordText } from './chord-text.js';
import { chordProTransformer } from './chordpro-transformer.js';
import {
  $createEmptySongNode,
  $escapeSong,
  $insertChord,
  $insertSong,
  $insertSongSection,
  $startChord,
  $storedChord,
  BRIDGE_ITEM,
  CHORD_ITEM,
  CHORUS_ITEM,
  DEFAULT_SECTION_LABELS,
  INSERT_CHORD_COMMAND,
  INSERT_SONG_COMMAND,
  INSERT_SONG_SECTION_COMMAND,
  type SectionLabels,
  SONG_ITEM,
  START_CHORD_COMMAND,
  VERSE_ITEM,
} from './commands.js';
import { CHORDS_EXTENSION_NAME, SONG_DOCUMENT_EXTENSION_NAME } from './names.js';
import {
  $createSongLineNode,
  $createSongNode,
  $isChordNode,
  $isSongLineNode,
  $isSongNode,
  $isSongSectionNode,
  CHORDS_NODES,
  ChordNode,
  SongLineNode,
  SongNode,
  SongSectionNode,
} from './nodes.js';
import { $pasteSong } from './paste.js';
import { $getSongNodeOf, $isTabLine } from './songs.js';

/** What a chord decorator is given to draw one chord. */
export interface ChordDecoration {
  editor: LexicalEditor;
  nodeKey: NodeKey;
  /** The stored symbol of the chord. */
  symbol: string;
}

/**
 * Draws a chord inside its element. What it returns is the node's decoration,
 * for whatever renders the editor's decorators; with React it is an element.
 */
export type ChordDecorator = (chord: ChordDecoration) => unknown;

export interface ChordsConfig {
  /** The view settings the editor starts with. */
  view: ViewSettings;
  /**
   * The words for the headings of new sections that the editor starts with.
   * Given labels replace the defaults one by one. To change them later, as
   * when the language of the page changes, use `setSectionLabels`.
   */
  sectionLabels: Partial<SectionLabels>;
  /**
   * Draws the chords. Null in an editor that draws nothing, such as one on a
   * server. `ChordsReactExtension` of `@eventuras/scribo-chords/react` sets it.
   */
  decorateChord: ChordDecorator | null;
  /**
   * Whether the arrow keys leave a song that is the first or last block of
   * the document, by adding a paragraph beside it.
   */
  escapeWithArrows: boolean;
  /**
   * Whether plain text pasted that reads as a song, ChordPro or chords over
   * lyrics, is pasted as one: into the song at the caret, as its lines and
   * section headings, or as a new song outside one. Other text is pasted as
   * text either way.
   */
  pasteSongs: boolean;
}

export interface ChordsOutput {
  /**
   * How chords are shown: transposed, with a capo, in a notation. A view
   * setting, kept beside the document and never written to it.
   */
  view: Signal<ViewSettings>;
  /**
   * The words for the headings of new sections, as they are now. They can
   * change while the editor lives; see {@link setSectionLabels}.
   */
  readonly sectionLabels: SectionLabels;
  /** The same words as a signal, to subscribe to. */
  sectionLabelsSignal: Signal<SectionLabels>;
  decorateChord: ChordDecorator | null;
}

/**
 * What this extension knows of the core's Markdown extension: its name and
 * that its config takes transformers. Written out, and not taken from
 * `@eventuras/scribo-core/markdown`, so that no declaration of the root entry
 * names `@lexical/markdown`, an optional peer.
 */
type MarkdownPeer = LexicalExtension<
  { transformers: unknown[] },
  typeof MARKDOWN_EXTENSION_NAME,
  unknown,
  unknown
>;

/** A song line holds text and chords; anything else in it becomes its text. */
function $normalizeSongChild(child: LexicalNode): void {
  if ($isSongLineNode(child) || $isSongSectionNode(child)) return;
  if (!$isElementNode(child) || child.isInline()) {
    // Text or a chord right in the song: give it a line.
    const line = $createSongLineNode();
    child.insertBefore(line);
    line.append(child);
    return;
  }
  const blocks = child.getChildren().some((node) => $isElementNode(node) && !node.isInline());
  if (!blocks) {
    child.replace($createSongLineNode(), true);
    return;
  }
  // A list, a quote or a song in the song: one line for each of its lines.
  for (const text of child.getTextContent().split(/\n+/)) {
    child.insertBefore($createSongLineNode().append($createTextNode(text)));
  }
  child.remove();
}

/**
 * The chords of a line as the text they stand for, `[Am]`. A tab is kept as
 * written and holds no chords: the reader and ChordPro take only its text, so
 * a chord left in a tab line would be lost.
 */
function $chordsToText(line: SongLineNode): void {
  for (const child of line.getChildren()) {
    if ($isChordNode(child)) child.replace($createTextNode(child.getTextContent()));
  }
}

/**
 * Makes text of the chords in every line of a song that is under a tab
 * heading: after a heading was put in or taken out, or lines were pasted.
 */
function $normalizeTabLines(song: SongNode): void {
  let tab = false;
  for (const child of song.getChildren()) {
    if ($isSongSectionNode(child)) tab = child.getKind() === 'tab';
    else if (tab && $isSongLineNode(child)) $chordsToText(child);
  }
}

/**
 * A song line or a section heading outside a song, as after a paste, gets a
 * song around it. The blocks of a song that follow it go into the same song.
 */
function $wrapOutsideSong(node: SongLineNode | SongSectionNode): void {
  const parent = node.getParent();
  if (parent === null || $isSongNode(parent)) return;
  const song = $createSongNode();
  node.insertBefore(song);
  let next: LexicalNode | null = node;
  while ($isSongLineNode(next) || $isSongSectionNode(next)) {
    const following: LexicalNode | null = next.getNextSibling();
    song.append(next);
    next = following;
  }
}

/**
 * Chords and songs for an editor: the song, section, line and chord nodes,
 * chords made by typing `[Am]` in a song line, the commands, the toolbar
 * items and, with the core's Markdown extension, a song as a fenced
 * `chordpro` block.
 *
 * It draws nothing itself. Add `ChordsReactExtension` from
 * `@eventuras/scribo-chords/react` to draw the chords with React.
 *
 * ```ts
 * dependencies: [BaseExtension, ChordsExtension]
 * // In another language, or with a view to start with:
 * dependencies: [configExtension(ChordsExtension, { sectionLabels: { verse: 'Vers' } })]
 * ```
 */
export const ChordsExtension = defineExtension({
  name: CHORDS_EXTENSION_NAME,
  nodes: CHORDS_NODES,
  dependencies: [BaseExtension],
  config: safeCast<ChordsConfig>({
    view: DEFAULT_VIEW,
    sectionLabels: DEFAULT_SECTION_LABELS,
    decorateChord: null,
    escapeWithArrows: true,
    pasteSongs: true,
  }),
  mergeConfig(config, overrides) {
    return {
      ...config,
      ...overrides,
      sectionLabels: { ...config.sectionLabels, ...overrides.sectionLabels },
    };
  },
  peerDependencies: [
    toolbarItems(SONG_ITEM, CHORD_ITEM, VERSE_ITEM, CHORUS_ITEM, BRIDGE_ITEM),
    declarePeerDependency<MarkdownPeer>(MARKDOWN_EXTENSION_NAME, {
      transformers: [chordProTransformer],
    }),
  ],
  build(_editor, config): ChordsOutput {
    const sectionLabels = signal<SectionLabels>({
      ...DEFAULT_SECTION_LABELS,
      ...config.sectionLabels,
    });
    return {
      view: signal(config.view),
      get sectionLabels() {
        return sectionLabels.peek();
      },
      sectionLabelsSignal: sectionLabels,
      decorateChord: config.decorateChord,
    };
  },
  register(editor, config, state) {
    // The words are read when a section is made, so new words need no new editor.
    const { view, sectionLabelsSignal: sectionLabels } = state.getOutput();
    return mergeRegister(
      // Typing `[Am]` in a song line makes a chord. What is typed is read
      // under the view of the moment.
      editor.registerNodeTransform(TextNode, (node) =>
        $transformChordText(node, (typed, text) =>
          $storedChord(typed, view.peek(), $getSongNodeOf(text))
        )
      ),
      // A chord lives in a song line. Anywhere else it is its text, `[Am]`.
      editor.registerNodeTransform(ChordNode, (node) => {
        const parent = node.getParent();
        if (parent !== null && !$isSongLineNode(parent)) {
          node.replace($createTextNode(node.getTextContent()));
        }
      }),
      // A song holds section headings and lines; other blocks, pasted or made
      // by a toolbar, become lines.
      editor.registerNodeTransform(SongNode, (node) => {
        for (const child of node.getChildren()) $normalizeSongChild(child);
        // Its blocks changed: lines may have come under a tab heading.
        $normalizeTabLines(node);
      }),
      editor.registerNodeTransform(SongLineNode, (node) => {
        $wrapOutsideSong(node);
        // A chord pasted or dropped into a line of a tab.
        if ($isTabLine(node)) $chordsToText(node);
      }),
      editor.registerNodeTransform(SongSectionNode, (node) => {
        $wrapOutsideSong(node);
        // Its kind may have changed, to a tab or from one.
        const song = node.getParent();
        if ($isSongNode(song)) $normalizeTabLines(song);
      }),
      editor.registerCommand(
        INSERT_CHORD_COMMAND,
        (typed) => $insertChord(typed, view.peek()),
        COMMAND_PRIORITY_EDITOR
      ),
      editor.registerCommand(START_CHORD_COMMAND, $startChord, COMMAND_PRIORITY_EDITOR),
      editor.registerCommand(
        INSERT_SONG_SECTION_COMMAND,
        (kind) => $insertSongSection(kind, sectionLabels.peek()),
        COMMAND_PRIORITY_EDITOR
      ),
      editor.registerCommand(
        INSERT_SONG_COMMAND,
        (song) => $insertSong(song, sectionLabels.peek()),
        COMMAND_PRIORITY_EDITOR
      ),
      // A song pasted as text becomes song nodes. Before the rich text
      // editor's own paste, which takes what this leaves.
      config.pasteSongs
        ? editor.registerCommand(
            PASTE_COMMAND,
            (event) => $pasteSong(event, view.peek()),
            COMMAND_PRIORITY_LOW
          )
        : () => {},
      config.escapeWithArrows
        ? mergeRegister(
            editor.registerCommand(
              KEY_ARROW_DOWN_COMMAND,
              () => $escapeSong('down'),
              COMMAND_PRIORITY_LOW
            ),
            editor.registerCommand(
              KEY_ARROW_UP_COMMAND,
              () => $escapeSong('up'),
              COMMAND_PRIORITY_LOW
            )
          )
        : () => {}
    );
  },
});

function output(editor: LexicalEditor): ChordsOutput {
  return getExtensionDependencyFromEditor(editor, ChordsExtension).output;
}

/** The view settings of an editor, as a signal to read or subscribe to. */
export function getChordsViewSignal(editor: LexicalEditor): ReadonlySignal<ViewSettings> {
  return output(editor).view;
}

/** How the editor shows chords now. */
export function getChordsView(editor: LexicalEditor): ViewSettings {
  return output(editor).view.peek();
}

/**
 * Changes how the editor shows chords: transposed, with a capo, in a notation.
 * The document is not touched: no update is made and the stored chords stay
 * as they are.
 */
export function setChordsView(
  editor: LexicalEditor,
  view: ViewSettings | ((current: ViewSettings) => ViewSettings)
): void {
  const current = output(editor).view;
  const next = typeof view === 'function' ? view(current.peek()) : view;
  const before = current.peek();
  if (
    next.transpose !== before.transpose ||
    next.capo !== before.capo ||
    next.notation !== before.notation
  ) {
    current.value = next;
  }
}

/** The words for the headings of new sections, as a signal to read or subscribe to. */
export function getSectionLabelsSignal(editor: LexicalEditor): ReadonlySignal<SectionLabels> {
  return output(editor).sectionLabelsSignal;
}

/** The words the editor gives the headings of new sections now. */
export function getSectionLabels(editor: LexicalEditor): SectionLabels {
  return output(editor).sectionLabelsSignal.peek();
}

/**
 * Changes the words for the headings of new sections, as when the language
 * of the page changes. Given words replace the current ones one by one. The
 * editor is not rebuilt and the document is not touched: headings that are
 * already there keep their text.
 *
 * This is the one place the words are kept. The toolbar items, the section
 * commands, the first verse of an empty song and the React `SectionButtons`
 * all read them from here.
 */
export function setSectionLabels(
  editor: LexicalEditor,
  labels: Partial<SectionLabels> | ((current: SectionLabels) => Partial<SectionLabels>)
): void {
  const current = output(editor).sectionLabelsSignal;
  const before = current.peek();
  const given = typeof labels === 'function' ? labels(before) : labels;
  const next = { ...before };
  let changed = false;
  for (const kind of Object.keys(before) as (keyof SectionLabels)[]) {
    const word = given[kind];
    if (word === undefined || word === before[kind]) continue;
    next[kind] = word;
    changed = true;
  }
  if (changed) current.value = next;
}

/**
 * Keeps the document to exactly one song. Blocks beside the song are moved
 * into it as lines, a second song is joined onto the first, and an empty
 * document gets a song with an empty first verse.
 */
function $keepOneSong(root: RootNode, sectionLabels: SectionLabels): void {
  const children = root.getChildren();
  if (children.length === 1 && $isSongNode(children[0])) return;

  const empty =
    children.length === 0 ||
    (children.length === 1 &&
      children[0]?.getType() === 'paragraph' &&
      children[0].getTextContentSize() === 0);
  if (empty) {
    const selected = $getSelection() !== null;
    const song = $createEmptySongNode(sectionLabels);
    root.clear().append(song);
    if (selected) song.getLastChild()?.selectStart();
    return;
  }

  let song = children.find($isSongNode);
  if (!song) {
    song = $createSongNode();
    root.append(song);
  }
  const index = children.indexOf(song);
  // The children of a second song, or the block itself.
  const blocks = (node: LexicalNode) => ($isSongNode(node) ? node.getChildren() : [node]);
  const before = (index === -1 ? children : children.slice(0, index)).flatMap(blocks);
  const after = index === -1 ? [] : children.slice(index + 1).flatMap(blocks);
  const first = song.getFirstChild();
  for (const block of before) {
    if (first) first.insertBefore(block);
    else song.append(block);
  }
  song.append(...after);
  for (const child of root.getChildren()) {
    if (!child.is(song)) child.remove();
  }
}

/**
 * Makes the editor a song editor: its document is one song and nothing else.
 * The toolbar item that inserts a song is hidden, and the arrow keys do not
 * leave the song.
 *
 * ```ts
 * dependencies: [SongDocumentExtension, ToolbarExtension]
 * ```
 */
export const SongDocumentExtension = defineExtension({
  name: SONG_DOCUMENT_EXTENSION_NAME,
  dependencies: [configExtension(ChordsExtension, { escapeWithArrows: false })],
  peerDependencies: [
    declarePeerDependency<typeof ToolbarExtension>(TOOLBAR_EXTENSION_NAME, {
      hidden: [SONG_ITEM.id],
    }),
  ],
  register(editor) {
    return editor.registerNodeTransform(RootNode, (root) =>
      $keepOneSong(root, output(editor).sectionLabels)
    );
  },
});
