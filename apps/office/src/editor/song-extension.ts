import {
  ChordsExtension,
  type SectionLabels,
  SongDocumentExtension,
} from '@eventuras/scribo-chords';
import {
  BaseExtension,
  buildEditorFromExtensions,
  configExtension,
  defineExtension,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import type { AnyLexicalExtension, LexicalEditor } from 'lexical';

/**
 * A song document, without anything that draws: the chords extension with the
 * words for new sections, and the rule that the whole document is one song.
 * It is what a headless editor is built from; the page adds
 * `ChordsReactExtension` on top to draw the chords (see song-editor.tsx).
 *
 * Text formats are hidden from the toolbar: a song line is words and chords.
 * So are the section items, which the page shows as `SectionButtons`.
 */
export function songExtension(sectionLabels: Partial<SectionLabels> = {}): AnyLexicalExtension {
  return defineExtension({
    name: 'loskontoret/song',
    dependencies: [
      BaseExtension,
      configExtension(ChordsExtension, { sectionLabels }),
      SongDocumentExtension,
      configExtension(ToolbarExtension, {
        hidden: [
          'paragraph',
          'bold',
          'italic',
          'strikethrough',
          'inline-code',
          'verse',
          'chorus',
          'bridge',
        ],
      }),
    ],
  });
}

/** A song editor without a DOM. */
export function headlessSongEditor(sectionLabels?: Partial<SectionLabels>): LexicalEditor {
  return buildEditorFromExtensions(songExtension(sectionLabels));
}
