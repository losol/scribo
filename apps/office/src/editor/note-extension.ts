import {
  BaseExtension,
  buildEditorFromExtensions,
  configExtension,
  defineExtension,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import { ChecklistExtension } from '@eventuras/scribo-core/extensions/checklist';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import { LinksExtension } from '@eventuras/scribo-core/extensions/link';
import { ListsExtension } from '@eventuras/scribo-core/extensions/list';
import { QuoteExtension } from '@eventuras/scribo-core/extensions/quote';
import { MarkdownExtension } from '@eventuras/scribo-core/markdown';
import type { LexicalEditor, SerializedEditorState } from 'lexical';

/**
 * The classes Lexical puts on a checklist and its items. It draws no box
 * itself: the stylesheet does (styles.css), in the item's leading edge, which
 * is where a click ticks it.
 */
export const NOTE_THEME = {
  list: {
    checklist: 'office-checklist',
    listitemChecked: 'office-checked',
    listitemUnchecked: 'office-unchecked',
  },
};

/**
 * What a note is made of, as scribo-core offers it: paragraphs and text
 * formats, two levels of headings, bullet and numbered lists, checklists,
 * quotes, links, Markdown shortcuts (`- [ ]` too) and Markdown out.
 *
 * A link's address is asked for and edited by `LinkEditor`, which the page
 * mounts (note-editor.tsx); without a DOM the link item does nothing.
 *
 * The extension draws nothing and needs no DOM, so the same one mounts in the
 * page and builds a headless editor for an export or a test.
 */
export const NoteExtension = defineExtension({
  name: 'loskontoret/note',
  theme: NOTE_THEME,
  dependencies: [
    BaseExtension,
    HeadingExtension,
    ListsExtension,
    ChecklistExtension,
    QuoteExtension,
    LinksExtension,
    MarkdownExtension,
    configExtension(ToolbarExtension, { hidden: ['h3', 'h4', 'inline-code'] }),
  ],
});

/** A note editor without a DOM. */
export function headlessNoteEditor(): LexicalEditor {
  return buildEditorFromExtensions(NoteExtension);
}

/**
 * A note to read, not to write: the same extension, with the stored body as
 * its state and the editor not editable (Lexical's own `editable: false`, as
 * scribo-core 0.2.1 takes extensions from Lexical as they are). Nothing can be
 * typed, a checklist's boxes do not toggle (Lexical's check list asks
 * `isEditable()` first), and no toolbar or link editor is mounted with it.
 */
export function noteReaderExtension(body: SerializedEditorState) {
  return defineExtension({
    name: 'loskontoret/note-reader',
    dependencies: [NoteExtension],
    editable: false,
    $initialEditorState: JSON.stringify(body),
  });
}

/** A note reader without a DOM. */
export function headlessNoteReader(body: SerializedEditorState): LexicalEditor {
  return buildEditorFromExtensions(noteReaderExtension(body));
}
