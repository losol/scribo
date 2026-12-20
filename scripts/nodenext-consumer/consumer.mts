/*
 * A consumer on `module` and `moduleResolution: "NodeNext"`, type-checked
 * against the built packages by `pnpm check:dist-types`. It imports from every
 * public entry point, through each package's `exports`, and picks names that
 * reach the entry through a relative re-export, which is where an import
 * without an extension leaves a NodeNext consumer with nothing: a name from
 * `export *` goes missing, and a name from `export { … } from` turns into
 * `any`, which the checks at the end refuse.
 */

import { MarkdownEditor as DeprecatedEditor } from '@eventuras/scribo';
import { calloutPlugin as deprecatedCallout } from '@eventuras/scribo/plugins/callout';
import { schedulePlugin as deprecatedSchedule } from '@eventuras/scribo/plugins/schedule';
import {
  applyOp,
  type Book,
  createBook,
  layoutBook,
  validateBook,
} from '@eventuras/scribo-book-core';
import { type BookOp, flowBook } from '@eventuras/scribo-book-core/book';
import { type Block, gridTemplate } from '@eventuras/scribo-book-core/grid';
import {
  coverImage,
  isMeasured,
  type PrinterProfile,
  type TextLine,
  type Typefaces,
} from '@eventuras/scribo-book-core/layout';
import { type BookPlan, planBook } from '@eventuras/scribo-book-core/plan';
import { type Suggestion, suggestLayouts } from '@eventuras/scribo-book-core/suggest';
import { BUILTIN_TEMPLATES, type Template } from '@eventuras/scribo-book-core/templates';
import {
  type Issue,
  validateBook as validateBookEntry,
} from '@eventuras/scribo-book-core/validate';
import { type PdfWarning, type RenderPdfOptions, renderPdf } from '@eventuras/scribo-book-pdf';
import {
  BookFlow,
  type BookViewProps,
  bookStops,
  type ImageUrl,
} from '@eventuras/scribo-book-react/reader';
import {
  $createChordNode,
  $transformChordText,
  CHORDS_NODES,
  ChordsExtension,
  type SerializedSongNode,
  setSong,
  songOf,
} from '@eventuras/scribo-chords';
import { CHORDPRO_TRANSFORMER } from '@eventuras/scribo-chords/markdown';
import { ChordChip, type ChordsLabels, PlayMode, useSong } from '@eventuras/scribo-chords/react';
import {
  CodePrismExtension,
  getLanguageFriendlyName,
  prismHighlighter,
} from '@eventuras/scribo-code-prism';
import {
  $getSelectedBlock,
  BaseExtension,
  defineExtension,
  emptyDocument,
  getChecklistItems,
  MARKDOWN_EXTENSION_NAME,
  ToolbarExtension,
  type ToolbarItem,
} from '@eventuras/scribo-core';
import { ChecklistExtension } from '@eventuras/scribo-core/extensions/checklist';
import {
  CodeBlocksExtension,
  type CodeHighlighter,
  codeBlocks,
} from '@eventuras/scribo-core/extensions/code';
import { HEADING_ITEMS, HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import { LinksExtension } from '@eventuras/scribo-core/extensions/link';
import { BULLET_LIST_ITEM, ListsExtension } from '@eventuras/scribo-core/extensions/list';
import { QuoteExtension } from '@eventuras/scribo-core/extensions/quote';
import { exportMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { MarkdownEditor, MarkdownInput, type ScriboPlugin } from '@eventuras/scribo-markdown';
import {
  CalloutExtension,
  type CalloutType,
  calloutPlugin,
} from '@eventuras/scribo-markdown/plugins/callout';
import {
  ScheduleExtension,
  type ScheduleItemData,
  schedulePlugin,
} from '@eventuras/scribo-markdown/plugins/schedule';
import {
  type Fraction,
  formatPart,
  frac,
  fractions,
  layoutPart,
  type Part,
  type PartParseOptions,
  parseChordPro,
  parsePart,
  parsePitch,
  readSong,
  type Song,
  timeline,
  transposeChord,
  type ViewKind,
} from '@eventuras/scribo-music-core';
import {
  layoutScore,
  NotationTextError,
  type Pitch,
  parseEvent,
} from '@eventuras/scribo-music-core/score';
import {
  formatChordPro,
  type ParseOptions,
  parseChord,
  viewSong,
} from '@eventuras/scribo-music-core/song';
import {
  INSERT_NOTATION_COMMAND,
  type NotationConfig,
  NotationExtension,
  NotationNode,
  notationFacts,
} from '@eventuras/scribo-notation';
import { NOTATION_TRANSFORMER } from '@eventuras/scribo-notation/markdown';
import {
  NotationBlock,
  ScoreView,
  type ScoreViewProps,
  TREBLE_CLEF,
} from '@eventuras/scribo-notation/react';
import { Placeholder, sanitizeLinkUrl, Toolbar, useToolbar } from '@eventuras/scribo-react';

export const part: Part = parsePart('c4 d4 e4 f4');
export const text: string = formatPart(part);
export const half: Fraction = fractions.add(frac(1, 4), frac(1, 4));

/** Every value imported above, under its local name. */
const values = {
  CodePrismExtension,
  getLanguageFriendlyName,
  prismHighlighter,
  ChordsExtension,
  $createChordNode,
  $transformChordText,
  CHORDS_NODES,
  setSong,
  songOf,
  CHORDPRO_TRANSFORMER,
  ChordChip,
  PlayMode,
  useSong,
  BaseExtension,
  defineExtension,
  emptyDocument,
  getChecklistItems,
  MARKDOWN_EXTENSION_NAME,
  ToolbarExtension,
  $getSelectedBlock,
  ChecklistExtension,
  CodeBlocksExtension,
  codeBlocks,
  HEADING_ITEMS,
  HeadingExtension,
  LinksExtension,
  BULLET_LIST_ITEM,
  ListsExtension,
  QuoteExtension,
  exportMarkdown,
  MarkdownExtension,
  MarkdownEditor,
  MarkdownInput,
  CalloutExtension,
  calloutPlugin,
  ScheduleExtension,
  schedulePlugin,
  layoutPart,
  parseChordPro,
  parsePitch,
  readSong,
  timeline,
  transposeChord,
  layoutScore,
  NotationTextError,
  parseEvent,
  formatChordPro,
  parseChord,
  viewSong,
  INSERT_NOTATION_COMMAND,
  NotationExtension,
  NotationNode,
  notationFacts,
  NOTATION_TRANSFORMER,
  NotationBlock,
  ScoreView,
  TREBLE_CLEF,
  Placeholder,
  sanitizeLinkUrl,
  Toolbar,
  useToolbar,
  applyOp,
  createBook,
  layoutBook,
  validateBook,
  flowBook,
  coverImage,
  isMeasured,
  BUILTIN_TEMPLATES,
  validateBookEntry,
  gridTemplate,
  suggestLayouts,
  planBook,
  BookFlow,
  bookStops,
  renderPdf,
  DeprecatedEditor,
  deprecatedCallout,
  deprecatedSchedule,
  parsePart,
  formatPart,
  frac,
  fractions,
};

/** Every type imported above, under its local name. */
interface Types {
  Book: Book;
  BookOp: BookOp;
  PrinterProfile: PrinterProfile;
  TextLine: TextLine;
  Typefaces: Typefaces;
  Template: Template;
  Issue: Issue;
  Block: Block;
  Suggestion: Suggestion;
  BookPlan: BookPlan;
  BookViewProps: BookViewProps;
  ImageUrl: ImageUrl;
  PdfWarning: PdfWarning;
  RenderPdfOptions: RenderPdfOptions;
  SerializedSongNode: SerializedSongNode;
  ChordsLabels: ChordsLabels;
  ToolbarItem: ToolbarItem;
  CodeHighlighter: CodeHighlighter;
  ScriboPlugin: ScriboPlugin;
  CalloutType: CalloutType;
  ScheduleItemData: ScheduleItemData;
  PartParseOptions: PartParseOptions;
  Song: Song;
  ViewKind: ViewKind;
  Pitch: Pitch;
  ParseOptions: ParseOptions;
  NotationConfig: NotationConfig;
  ScoreViewProps: ScoreViewProps;
}

declare const brand: unique symbol;

/**
 * `true` for `any`, and for the error type an unresolved re-export gives,
 * which `0 extends 1 & T` does not catch. Nothing real has the brand.
 */
type IsAny<T> = [T] extends [{ readonly [brand]: true }] ? true : false;

/** The names whose type is `any`; the error lists them. */
type AnyNames<T> = { [K in keyof T]: IsAny<T[K]> extends true ? K : never }[keyof T];

export const valuesThatAreAny: never = null as unknown as AnyNames<typeof values>;
export const typesThatAreAny: never = null as unknown as AnyNames<Types>;
