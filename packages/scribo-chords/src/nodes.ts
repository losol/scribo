import type { SectionKind, SongMeta } from '@eventuras/scribo-music-core/song';
import { getPeerDependencyFromEditor } from '@lexical/extension';
import {
  $applyNodeReplacement,
  DecoratorNode,
  ElementNode,
  type LexicalEditor,
  type LexicalNode,
  type LexicalUpdateJSON,
  type NodeKey,
  type RangeSelection,
  type SerializedElementNode,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import type { ChordsExtension } from './extension.js';
import { CHORDS_EXTENSION_NAME } from './names.js';

/* ------------------------------------------------------------------ chord */

export type SerializedChordNode = Spread<{ symbol: string }, SerializedLexicalNode>;

/**
 * A chord: a point mark in a song line, anchored before the text that follows
 * it. Its symbol is stored in English names at sounding pitch; how it is shown
 * (transposed, with a capo, with H or B) is a view setting and not part of the
 * node. A symbol with a leading `*` is an annotation.
 *
 * The text content of a chord is `[symbol]`, so the text of a song line is
 * ChordPro.
 *
 * This class holds no React and no DOM beyond its own element. What is drawn
 * inside the element comes from the `decorateChord` setting of the chords
 * extension, which `@eventuras/scribo-chords/react` sets; without it a chord
 * decorates to nothing, as in an editor on a server.
 */
export class ChordNode extends DecoratorNode<unknown> {
  // Every stored property is assigned in the constructor, as the Yjs binding
  // copies a node's own properties.
  __symbol: string;

  static getType(): string {
    return 'chord';
  }

  static clone(node: ChordNode): ChordNode {
    return new ChordNode(node.__symbol, node.__key);
  }

  static importJSON(json: SerializedChordNode): ChordNode {
    return $createChordNode(json.symbol);
  }

  constructor(symbol = '', key?: NodeKey) {
    super(key);
    this.__symbol = symbol;
  }

  exportJSON(): SerializedChordNode {
    return { ...super.exportJSON(), symbol: this.getSymbol() };
  }

  getSymbol(): string {
    return this.getLatest().__symbol;
  }

  setSymbol(symbol: string): this {
    const self = this.getWritable();
    self.__symbol = symbol;
    return self;
  }

  createDOM(): HTMLElement {
    const element = document.createElement('span');
    element.className = 'scribo-chords-chord';
    return element;
  }

  updateDOM(): false {
    return false;
  }

  getTextContent(): string {
    return `[${this.getSymbol()}]`;
  }

  isInline(): true {
    return true;
  }

  /**
   * False, so the caret passes a chord in one key press. Measured in Chromium:
   * when a chord can be selected with the keyboard, the right arrow stops on
   * each chord as a node selection, typing is swallowed while one is selected
   * and Backspace then deletes it. With false the caret hops over the chord,
   * Backspace right after it and Delete right before it remove it whole, and
   * typing works. A pointer still reaches the chord, to edit it.
   */
  isKeyboardSelectable(): false {
    return false;
  }

  decorate(editor: LexicalEditor): unknown {
    const chords = getPeerDependencyFromEditor<typeof ChordsExtension>(
      editor,
      CHORDS_EXTENSION_NAME
    );
    const decorate = chords?.output.decorateChord;
    return decorate ? decorate({ editor, nodeKey: this.__key, symbol: this.__symbol }) : null;
  }
}

export function $createChordNode(symbol: string): ChordNode {
  return $applyNodeReplacement(new ChordNode(symbol));
}

export function $isChordNode(node: LexicalNode | null | undefined): node is ChordNode {
  return node instanceof ChordNode;
}

/* -------------------------------------------------------------- song line */

/** One line of a song: text with chords in it. Enter makes a new line. */
export class SongLineNode extends ElementNode {
  static getType(): string {
    return 'song-line';
  }

  static clone(node: SongLineNode): SongLineNode {
    return new SongLineNode(node.__key);
  }

  static importJSON(json: SerializedElementNode): SongLineNode {
    return $createSongLineNode().updateFromJSON(json);
  }

  createDOM(): HTMLElement {
    const element = document.createElement('div');
    element.className = 'scribo-chords-line';
    return element;
  }

  updateDOM(): false {
    return false;
  }

  canIndent(): false {
    return false;
  }

  insertNewAfter(_selection: RangeSelection, restoreSelection?: boolean): SongLineNode {
    const line = $createSongLineNode();
    this.insertAfter(line, restoreSelection);
    return line;
  }

  /**
   * Backspace at the start of the line right under a section label must not
   * glue the line onto the label.
   */
  collapseAtStart(): boolean {
    const previous = this.getPreviousSibling();
    if (!$isSongSectionNode(previous)) return false;
    if (this.isEmpty()) {
      previous.selectEnd();
      this.remove();
    }
    return true;
  }
}

export function $createSongLineNode(): SongLineNode {
  return $applyNodeReplacement(new SongLineNode());
}

export function $isSongLineNode(node: LexicalNode | null | undefined): node is SongLineNode {
  return node instanceof SongLineNode;
}

/* ----------------------------------------------------------- song section */

export type SerializedSongSectionNode = Spread<{ kind: SectionKind }, SerializedElementNode>;

/**
 * The heading of a section of a song. Its text is the label, such as
 * `Verse 1`. The section holds no lines itself: it runs to the next section
 * node, so a song is a flat list of section and line blocks.
 */
export class SongSectionNode extends ElementNode {
  __kind: SectionKind;

  static getType(): string {
    return 'song-section';
  }

  static clone(node: SongSectionNode): SongSectionNode {
    return new SongSectionNode(node.__kind, node.__key);
  }

  static importJSON(json: SerializedSongSectionNode): SongSectionNode {
    return $createSongSectionNode(json.kind).updateFromJSON(json);
  }

  constructor(kind: SectionKind = 'verse', key?: NodeKey) {
    super(key);
    this.__kind = kind;
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedSongSectionNode>): this {
    return super.updateFromJSON(json).setKind(json.kind);
  }

  exportJSON(): SerializedSongSectionNode {
    return { ...super.exportJSON(), kind: this.getKind() };
  }

  getKind(): SectionKind {
    return this.getLatest().__kind;
  }

  setKind(kind: SectionKind): this {
    const self = this.getWritable();
    self.__kind = kind;
    return self;
  }

  createDOM(): HTMLElement {
    const element = document.createElement('div');
    element.className = 'scribo-chords-section';
    element.dataset.kind = this.__kind;
    return element;
  }

  updateDOM(previous: SongSectionNode, element: HTMLElement): false {
    if (previous.__kind !== this.__kind) element.dataset.kind = this.__kind;
    return false;
  }

  canIndent(): false {
    return false;
  }

  insertNewAfter(_selection: RangeSelection, restoreSelection?: boolean): SongLineNode {
    const line = $createSongLineNode();
    this.insertAfter(line, restoreSelection);
    return line;
  }

  /** Backspace at the start of an empty label removes the section heading. */
  collapseAtStart(): boolean {
    if (this.isEmpty()) {
      const previous = this.getPreviousSibling();
      if (previous) {
        previous.selectEnd();
        this.remove();
      }
    }
    return true;
  }
}

export function $createSongSectionNode(kind: SectionKind = 'verse'): SongSectionNode {
  return $applyNodeReplacement(new SongSectionNode(kind));
}

export function $isSongSectionNode(node: LexicalNode | null | undefined): node is SongSectionNode {
  return node instanceof SongSectionNode;
}

/* ------------------------------------------------------------------- song */

export type SerializedSongNode = Spread<{ title: string; meta: SongMeta }, SerializedElementNode>;

/**
 * A song: a block that holds section headings and lines, and the song's title
 * and meta (key, tempo, …). A document can be one song, or hold songs among
 * other blocks.
 *
 * The meta is a plain object and is replaced, never changed in place.
 */
export class SongNode extends ElementNode {
  __title: string;
  __meta: SongMeta;

  static getType(): string {
    return 'song';
  }

  static clone(node: SongNode): SongNode {
    return new SongNode(node.__title, node.__meta, node.__key);
  }

  static importJSON(json: SerializedSongNode): SongNode {
    return $createSongNode().updateFromJSON(json);
  }

  constructor(title = '', meta: SongMeta = {}, key?: NodeKey) {
    super(key);
    this.__title = title;
    this.__meta = meta;
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedSongNode>): this {
    return super
      .updateFromJSON(json)
      .setTitle(json.title ?? '')
      .setMeta(json.meta ?? {});
  }

  exportJSON(): SerializedSongNode {
    return { ...super.exportJSON(), title: this.getTitle(), meta: this.getMeta() };
  }

  getTitle(): string {
    return this.getLatest().__title;
  }

  setTitle(title: string): this {
    const self = this.getWritable();
    self.__title = title;
    return self;
  }

  /** The song's meta. Treat it as read-only and change it with {@link setMeta}. */
  getMeta(): SongMeta {
    return this.getLatest().__meta;
  }

  setMeta(meta: SongMeta): this {
    const self = this.getWritable();
    self.__meta = { ...meta };
    return self;
  }

  createDOM(): HTMLElement {
    const element = document.createElement('div');
    element.className = 'scribo-chords-song';
    this.updateAttributes(element);
    return element;
  }

  updateDOM(previous: SongNode, element: HTMLElement): false {
    if (previous.__title !== this.__title || previous.__meta !== this.__meta) {
      this.updateAttributes(element);
    }
    return false;
  }

  private updateAttributes(element: HTMLElement): void {
    // For a stylesheet: the title can be shown with `attr(data-title)`.
    if (this.__title) element.dataset.title = this.__title;
    else delete element.dataset.title;
    if (this.__meta.key) element.dataset.key = this.__meta.key;
    else delete element.dataset.key;
  }

  canBeEmpty(): false {
    return false;
  }

  canIndent(): false {
    return false;
  }
}

export function $createSongNode(title = '', meta: SongMeta = {}): SongNode {
  return $applyNodeReplacement(new SongNode(title, { ...meta }));
}

export function $isSongNode(node: LexicalNode | null | undefined): node is SongNode {
  return node instanceof SongNode;
}

/** The node classes of the chords extension. */
export const CHORDS_NODES = [SongNode, SongSectionNode, SongLineNode, ChordNode];
