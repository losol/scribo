// @vitest-environment node
import { BaseExtension, buildEditorFromExtensions, defineExtension } from '@eventuras/scribo-core';
import { exportMarkdown, importMarkdown, MarkdownExtension } from '@eventuras/scribo-core/markdown';
import {
  formatChordPro,
  formatSongText,
  parseChordPro,
  SAMPLE_CHORDPRO,
  viewSong,
} from '@eventuras/scribo-music-core/song';
import { $isElementNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $getSongNodes,
  $isChordNode,
  $isSongLineNode,
  ChordsExtension,
  getChordsView,
  getSong,
  INSERT_CHORD_COMMAND,
  SongDocumentExtension,
  setChordsView,
  setSong,
  songOf,
  stateOfSong,
} from './index.js';

/**
 * The Lexical entry on a server: Node, no DOM, no React. An import of React
 * or a touch of `document` anywhere in what `./index` loads fails this file.
 */
describe('the chords extension without a DOM or React', () => {
  it('runs where there is no document', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof window).toBe('undefined');
  });

  it('builds an editor, takes a song and gives it back', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, ChordsExtension] })
    );
    const song = parseChordPro(SAMPLE_CHORDPRO);
    setSong(editor, song);

    expect(getSong(editor)).toEqual(song);
    expect(formatChordPro(getSong(editor) ?? song)).toBe(formatChordPro(song));
    // The chord nodes are there, and draw nothing: no decorator is set.
    const decorations = editor.getEditorState().read(() =>
      $getSongNodes()
        .flatMap((node) => node.getChildren())
        .flatMap((block) => ($isElementNode(block) ? block.getChildren() : []))
        .filter($isChordNode)
        .map((chord) => chord.decorate(editor))
    );
    expect(decorations.length).toBeGreaterThan(4);
    expect(new Set(decorations)).toEqual(new Set([null]));
    editor.dispose();
  });

  it('reads and writes the stored JSON without an editor', () => {
    const song = parseChordPro(SAMPLE_CHORDPRO);
    const state = stateOfSong(song);
    expect(songOf(JSON.parse(JSON.stringify(state)))).toEqual(song);

    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, ChordsExtension] })
    );
    editor.setEditorState(editor.parseEditorState(JSON.stringify(state)));
    expect(editor.getEditorState().toJSON()).toEqual(state);
    editor.dispose();
  });

  it('keeps view settings out of the document', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({ name: '[headless]', dependencies: [BaseExtension, SongDocumentExtension] })
    );
    setSong(editor, parseChordPro(SAMPLE_CHORDPRO));
    const before = JSON.stringify(editor.getEditorState().toJSON());

    setChordsView(editor, { transpose: 2, capo: 1, notation: 'nordic' });
    expect(getChordsView(editor)).toEqual({ transpose: 2, capo: 1, notation: 'nordic' });
    expect(JSON.stringify(editor.getEditorState().toJSON())).toBe(before);

    // A chord typed under that view is stored at the sounding pitch: what is
    // shown as H, one semitone up, is stored as A#, spelled for the song's key of G.
    editor.update(
      () => {
        $getSongNodes()[0]?.getChildren().filter($isSongLineNode).at(-1)?.selectEnd();
        editor.dispatchCommand(INSERT_CHORD_COMMAND, 'H');
      },
      { discrete: true }
    );
    const bridge = getSong(editor)?.sections.find((section) => section.kind === 'bridge');
    expect(bridge?.lines.at(-1)?.at(-1)).toEqual({ chord: 'A#', text: '' });
    editor.dispose();
  });

  it('puts a song in Markdown as a fenced chordpro block and reads it back', () => {
    const editor = buildEditorFromExtensions(
      defineExtension({
        name: '[headless]',
        dependencies: [BaseExtension, ChordsExtension, MarkdownExtension],
      })
    );
    const markdown = [
      'Before.',
      '',
      '```chordpro',
      '{title: Test}',
      '',
      '[C]One [G]two',
      '```',
    ].join('\n');
    importMarkdown(editor, markdown);

    expect(getSong(editor)?.title).toBe('Test');
    expect(exportMarkdown(editor)).toBe(markdown);
    editor.dispose();
  });

  it('gives a song as plain text for a server to send', () => {
    const song = viewSong(parseChordPro(SAMPLE_CHORDPRO), {
      transpose: 0,
      capo: 0,
      notation: 'english',
    });
    const text = formatSongText(song);
    expect(text).toContain(song.title);
    expect(text).not.toContain('[');
  });
});
