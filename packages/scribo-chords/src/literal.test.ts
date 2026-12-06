// @vitest-environment jsdom
import { BaseExtension, exportJSON, importJSON } from '@eventuras/scribo-core';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import { formatChordPro, parseChordPro } from '@eventuras/scribo-music-core/song';
import { $getSelection, $isRangeSelection, $isTextNode, type TextNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $getChordSymbols,
  $getSongNodes,
  $isLiteralText,
  ChordsExtension,
  getSong,
  setSong,
  songOf,
  stateOfSong,
} from './index.js';
import { buildEditor, parts, read, update } from './testing/editor.js';

type Editor = ReturnType<typeof buildEditor>;

const LINE = 'Sing \\[Am\\] here';
const BLOCK = ['```chordpro', '{title: Sic}', '', '[C]Sing \\[Am\\] here \\[sic\\]', '```'].join(
  '\n'
);

const songEditor = () => buildEditor(BaseExtension, ChordsExtension, MarkdownExtension);

function loaded(chordPro = LINE): Editor {
  const editor = songEditor();
  setSong(editor, parseChordPro(chordPro));
  return editor;
}

const chordPro = (editor: Editor) => formatChordPro(getSong(editor) ?? parseChordPro('')).trimEnd();

const chords = (editor: Editor) => read(editor, () => $getSongNodes().flatMap($getChordSymbols));

/** The text node of the first song with exactly this text. */
function $textNode(text: string): TextNode {
  const node = $getSongNodes()[0]
    ?.getAllTextNodes()
    .find((candidate) => candidate.getTextContent() === text);
  if (!node) throw new Error(`No text node "${text}"`);
  return node;
}

/** Types at an offset of the text node with this text, as the keyboard does. */
function type(editor: Editor, inNode: string, offset: number, typed: string) {
  update(editor, () => {
    $textNode(inNode).select(offset, offset);
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) throw new Error('No selection');
    selection.insertText(typed);
  });
}

describe('literal brackets in the lyrics of a loaded song', () => {
  it('stay text when the song is set, and are written back with their backslashes', () => {
    const editor = loaded();

    expect(chords(editor)).toEqual([]);
    expect(parts(editor, 0, 0)).toEqual(['Sing ', '[Am]', ' here']);
    expect(chordPro(editor)).toBe(LINE);
    expect(read(editor, () => $isLiteralText($textNode('[Am]')))).toBe(true);
    expect(read(editor, () => $isLiteralText($textNode('Sing ')))).toBe(false);
  });

  it('stay text when the song comes from Markdown, and round-trip', () => {
    const editor = songEditor();
    importMarkdown(editor, BLOCK);

    expect(chords(editor)).toEqual(['C']);
    expect(exportMarkdown(editor)).toBe(BLOCK);

    type(editor, 'Sing ', 5, 'out ');
    expect(chords(editor)).toEqual(['C']);
    expect(exportMarkdown(editor)).toBe(BLOCK.replace('Sing ', 'Sing out '));
  });

  it('stay text when text is typed elsewhere in the line', () => {
    const editor = loaded();
    type(editor, 'Sing ', 0, 'Now ');
    type(editor, ' here', 5, ' and there');

    expect(chords(editor)).toEqual([]);
    expect(chordPro(editor)).toBe('Now Sing \\[Am\\] here and there');
  });

  it('do not stop a chord typed elsewhere in the line', () => {
    const editor = loaded();
    type(editor, ' here', 5, ' [G]now');
    type(editor, 'Sing ', 0, '[C]');

    expect(parts(editor, 0, 0)).toEqual(['[C]', 'Sing ', '[Am]', ' here ', '[G]', 'now']);
    expect(chordPro(editor)).toBe('[C]Sing \\[Am\\] here [G]now');
  });

  it('do not take in what is typed at their edges: a chord typed there is a chord', () => {
    const editor = loaded('Sing \\[Am\\]');
    // The caret at the end of the line stands in the literal text node.
    type(editor, '[Am]', 4, ' [G]');
    expect(parts(editor, 0, 0)).toEqual(['Sing ', '[Am]', ' ', '[G]']);

    type(editor, '[Am]', 0, '[D]');
    expect(parts(editor, 0, 0)).toEqual(['Sing ', '[D]', '[Am]', ' ', '[G]']);
    expect(chordPro(editor)).toBe('Sing [D]\\[Am\\] [G]');
    expect(read(editor, () => $isLiteralText($textNode('[Am]')))).toBe(true);
  });

  it('stay text when edited between the brackets', () => {
    const editor = loaded();
    type(editor, '[Am]', 3, '7');

    expect(parts(editor, 0, 0)).toEqual(['Sing ', '[Am7]', ' here']);
    expect(chordPro(editor)).toBe('Sing \\[Am7\\] here');

    // And still after the next edit of the line.
    type(editor, '[Am7]', 1, 'D/');
    type(editor, ' here', 5, '!');
    expect(chords(editor)).toEqual([]);
    expect(chordPro(editor)).toBe('Sing \\[D/Am7\\] here!');
  });

  it('are plain text again once a bracket is deleted', () => {
    const editor = loaded();
    update(editor, () => {
      const node = $textNode('[Am]');
      node.setTextContent('[Am');
      node.select(3, 3);
    });

    expect(parts(editor, 0, 0)).toEqual(['Sing [Am here']);
    // Typing the bracket again is typing a chord.
    type(editor, 'Sing [Am here', 8, ']');
    expect(parts(editor, 0, 0)).toEqual(['Sing ', '[Am]', ' here']);
    expect(chords(editor)).toEqual(['Am']);
  });

  it('keep two equal brackets in a row, also after the text between them is deleted', () => {
    const editor = loaded('\\[Am\\]\\[Am\\] and \\[Am\\]x\\[Am\\]');
    update(editor, () => $textNode('x').remove());
    type(editor, ' and ', 5, 'so ');

    expect(chords(editor)).toEqual([]);
    expect(chordPro(editor)).toBe('\\[Am\\]\\[Am\\] and so \\[Am\\]\\[Am\\]');
  });

  it('are stored in the JSON, by an editor and by stateOfSong alike', () => {
    const editor = loaded();
    const json = exportJSON(editor);

    expect(stateOfSong(parseChordPro(LINE))).toEqual(json);
    expect(formatChordPro(songOf(json) ?? parseChordPro('')).trimEnd()).toBe(LINE);

    const other = songEditor();
    importJSON(other, json);
    type(other, ' here', 5, ' again');
    expect(chords(other)).toEqual([]);
    expect(chordPro(other)).toBe('Sing \\[Am\\] here again');
    expect(read(other, () => $isTextNode($textNode('[Am]')))).toBe(true);
  });

  it('leave a tab as it was: its brackets are text without a mark', () => {
    const editor = loaded('{start_of_tab}\ne|--[Am]--|\n{end_of_tab}');

    expect(read(editor, () => $isLiteralText($textNode('e|--[Am]--|')))).toBe(false);
    expect(chords(editor)).toEqual([]);
  });
});
