// @vitest-environment jsdom
import { BaseExtension, exportJSON, importJSON } from '@eventuras/scribo-core';
import { formatChordPro, parseChordPro, SAMPLE_CHORDPRO } from '@eventuras/scribo-music-core/song';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $createChordNode,
  $createSongLineNode,
  $createSongNode,
  $createSongSectionNode,
  $getSong,
  $getSongNodes,
  $isChordNode,
  $setSong,
  ChordNode,
  ChordsExtension,
  getSong,
  SongLineNode,
  SongNode,
  SongSectionNode,
  setSong,
  songOf,
  songsOf,
  stateOfSong,
} from './index.js';
import { blocks, buildEditor, parts, read, update } from './testing/editor.js';

const SAMPLE = parseChordPro(SAMPLE_CHORDPRO);

function songEditor() {
  const editor = buildEditor(BaseExtension, ChordsExtension);
  setSong(editor, SAMPLE);
  return editor;
}

describe('the song nodes', () => {
  it('have their own types', () => {
    expect([
      SongNode.getType(),
      SongSectionNode.getType(),
      SongLineNode.getType(),
      ChordNode.getType(),
    ]).toEqual(['song', 'song-section', 'song-line', 'chord']);
  });

  it('hold a song as flat section and line blocks in a song block', () => {
    const editor = songEditor();

    expect(blocks(editor).slice(0, 5)).toEqual([
      'song',
      '  song-section: Vers 1',
      '  song-line: [G]Ferga går klokka [D]åtte, og [Em]regnet fyller [C]kaia',
      '  song-line: [G]Kaffe-Kurt har [D]kaffen klar, [C]koppen er så [G]varm',
      '  song-section: Refreng',
    ]);
    expect(parts(editor, 0, 1).slice(0, 3)).toEqual(['[G]', 'Ferga går klokka ', '[D]']);
  });

  it('give the song back, title and meta included', () => {
    const editor = songEditor();

    expect(getSong(editor)).toEqual(SAMPLE);
    expect(formatChordPro(getSong(editor) ?? SAMPLE)).toBe(SAMPLE_CHORDPRO);
  });

  it('export JSON that reads back to the same document', () => {
    const editor = songEditor();
    const json = exportJSON(editor);
    const song = json.root.children[0] as unknown as Record<string, unknown>;

    expect(song).toMatchObject({
      type: 'song',
      version: 1,
      title: 'Ferga går klokka åtte',
      meta: { artist: 'Bandet Sjøsprøyt', key: 'G', tempo: 96, time: '4/4' },
    });
    const children = song.children as Array<Record<string, unknown>>;
    expect(children[0]).toMatchObject({ type: 'song-section', kind: 'verse', version: 1 });
    expect((children[1]?.children as unknown[] | undefined)?.[0]).toEqual({
      type: 'chord',
      version: 1,
      symbol: 'G',
    });

    const other = buildEditor(BaseExtension, ChordsExtension);
    importJSON(other, JSON.stringify(json));
    expect(exportJSON(other)).toEqual(json);
    expect(getSong(other)).toEqual(SAMPLE);
  });

  it('keep the kind of a section and the meta of a song through a clone', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const chord = $createChordNode('F#m');
      // The Yjs binding copies own properties, so the symbol must be one.
      expect(Object.keys(chord)).toContain('__symbol');
      expect(ChordNode.clone(chord).getSymbol()).toBe('F#m');
      expect($isChordNode(chord)).toBe(true);
      expect($isElementNode(chord)).toBe(false);
      expect(SongSectionNode.clone($createSongSectionNode('bridge')).getKind()).toBe('bridge');
      const song = $createSongNode('Kaiavisa', { key: 'Am' });
      expect(SongNode.clone(song).getTitle()).toBe('Kaiavisa');
      expect(SongNode.clone(song).getMeta()).toEqual({ key: 'Am' });
    });
  });

  it('are written and read by the functions over the JSON, without an editor', () => {
    const editor = songEditor();
    const fromEditor = exportJSON(editor);

    // The same JSON an editor exports, but for the text direction it learns from the text.
    const state = stateOfSong(SAMPLE);
    const other = buildEditor(BaseExtension, ChordsExtension);
    importJSON(other, JSON.stringify(state));
    expect(exportJSON(other)).toEqual(fromEditor);

    expect(songOf(fromEditor)).toEqual(SAMPLE);
    expect(songOf(state)).toEqual(SAMPLE);
    expect(songsOf(state)).toHaveLength(1);
    expect(songOf({ root: { ...state.root, children: [] } })).toBeNull();
  });

  it('merge text of different formats into the text of a segment', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const line = $createSongLineNode().append(
        $createTextNode('to '),
        $createTextNode('deler').toggleFormat('bold'),
        $createChordNode('Am'),
        $createTextNode('etter')
      );
      $getRoot().clear().append($createSongNode('Kaia').append(line));
    });

    const expected = [{ text: 'to deler' }, { chord: 'Am', text: 'etter' }];
    expect(getSong(editor)?.sections[0]?.lines[0]).toEqual(expected);
    expect(songOf(exportJSON(editor))?.sections[0]?.lines[0]).toEqual(expected);
  });

  it('find the songs among other blocks', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $setSong(SAMPLE);
      $getRoot().append(
        $createParagraphNode().append($createTextNode('Mellom sangene')),
        $createSongNode('Kaiavisa').append($createSongLineNode())
      );
    });

    expect(read(editor, () => $getSongNodes().map((node) => node.getTitle()))).toEqual([
      'Ferga går klokka åtte',
      'Kaiavisa',
    ]);
    expect(songsOf(exportJSON(editor)).map((song) => song.title)).toEqual([
      'Ferga går klokka åtte',
      'Kaiavisa',
    ]);
    expect(read(editor, $getSong)?.title).toBe('Ferga går klokka åtte');
  });
});

describe('a chord', () => {
  it('reads as its symbol in brackets, so a line reads as ChordPro', () => {
    const editor = songEditor();

    expect(blocks(editor)[2]).toBe(
      '  song-line: [G]Ferga går klokka [D]åtte, og [Em]regnet fyller [C]kaia'
    );
  });

  it('cannot be selected with the keyboard, so the caret passes it in one key', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const chord = $createChordNode('Am');
      expect(chord.isKeyboardSelectable()).toBe(false);
      expect(chord.isInline()).toBe(true);
    });
  });

  it('becomes its text outside a song line', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot()
        .clear()
        .append($createParagraphNode().append($createTextNode('før '), $createChordNode('Am')));
    });

    expect(blocks(editor)).toEqual(['paragraph: før [Am]']);
    expect(
      read(editor, () => {
        const paragraph = $getRoot().getFirstChild();
        return $isElementNode(paragraph) && paragraph.getChildren().every($isTextNode);
      })
    ).toBe(true);
  });
});

describe('a song', () => {
  it('turns other blocks in it into lines', () => {
    const editor = songEditor();
    update(editor, () => {
      const song = $getSongNodes()[0];
      song?.append($createParagraphNode().append($createTextNode('limt [Am]inn')));
    });

    expect(blocks(editor).at(-1)).toBe('  song-line: limt [Am]inn');
    // The brackets in the pasted text became a chord.
    const last = blocks(editor).length - 2;
    expect(parts(editor, 0, last)).toEqual(['limt ', '[Am]', 'inn']);
  });

  it('is put around lines that end up outside one', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot()
        .clear()
        .append(
          $createParagraphNode().append($createTextNode('Et avsnitt')),
          $createSongSectionNode('verse').append($createTextNode('Vers 1')),
          $createSongLineNode().append($createChordNode('C'), $createTextNode('linje'))
        );
    });

    expect(blocks(editor)).toEqual([
      'paragraph: Et avsnitt',
      'song',
      '  song-section: Vers 1',
      '  song-line: [C]linje',
    ]);
  });

  it('is removed with its last block', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const line = $createSongLineNode();
      $getRoot().clear().append($createParagraphNode(), $createSongNode().append(line));
      line.remove();
    });

    expect(blocks(editor)).toEqual(['paragraph: ']);
  });
});
