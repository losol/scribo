// @vitest-environment jsdom
import {
  BaseExtension,
  configExtension,
  getToolbarItems,
  readToolbarState,
  runToolbarItem,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import {
  $createParagraphNode,
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $isElementNode,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  type LexicalNode,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $getSongNodes,
  $isChordNode,
  $retypeChord,
  $setSong,
  ChordsExtension,
  getChordsView,
  getSong,
  INSERT_CHORD_COMMAND,
  INSERT_SONG_COMMAND,
  INSERT_SONG_SECTION_COMMAND,
  SongDocumentExtension,
  START_CHORD_COMMAND,
  setChordsView,
} from './index';
import { parseChordPro, SAMPLE_CHORDPRO } from './song';
import { $selectIn, blocks, buildEditor, parts, read, run, update } from './testing/editor';

const SONG = parseChordPro(
  '{key: G}\n{start_of_verse: Vers 1}\n[G]Kaffen er klar\nlinje to\n{end_of_verse}\n'
);

function songEditor(...extensions: Parameters<typeof buildEditor>) {
  const editor = buildEditor(BaseExtension, ChordsExtension, ToolbarExtension, ...extensions);
  update(editor, () => {
    $setSong(SONG);
  });
  return editor;
}

function firstChordKey(editor: ReturnType<typeof songEditor>): string {
  return read(editor, () => {
    const find = (node: LexicalNode): string | null => {
      if ($isChordNode(node)) return node.getKey();
      if (!$isElementNode(node)) return null;
      for (const child of node.getChildren()) {
        const key = find(child);
        if (key) return key;
      }
      return null;
    };
    return find($getRoot()) ?? '';
  });
}

describe('inserting a chord', () => {
  it('puts the chord at the selection in a song line', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 1], 'Kaffen '.length));

    expect(run(editor, INSERT_CHORD_COMMAND, 'Am')).toBe(true);
    expect(parts(editor, 0, 1)).toEqual(['[G]', 'Kaffen ', '[Am]', 'er klar']);
  });

  it('goes to the line below from a section heading', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 0]));

    run(editor, INSERT_CHORD_COMMAND, 'D');
    expect(parts(editor, 0, 1)).toEqual(['[D]', '[G]', 'Kaffen er klar']);
  });

  it('reads the chord as it is shown: in the notation and at the shown pitch', () => {
    const editor = songEditor();
    setChordsView(editor, { transpose: 2, capo: 0, notation: 'nordic' });
    update(editor, () => $selectIn([0, 2]));

    // Shown Hm at +2 is the stored Am.
    run(editor, INSERT_CHORD_COMMAND, 'Hm');
    expect(parts(editor, 0, 2)).toEqual(['linje to', '[Am]']);
  });

  it('refuses text that is no chord, and a selection outside a song', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    expect(run(editor, INSERT_CHORD_COMMAND, 'hei')).toBe(false);

    update(editor, () => {
      const paragraph = $createParagraphNode().append($createTextNode('utenfor'));
      $getRoot().append(paragraph);
      paragraph.selectEnd();
    });
    expect(run(editor, INSERT_CHORD_COMMAND, 'Am')).toBe(false);
    expect(blocks(editor).at(-1)).toBe('paragraph: utenfor');
  });

  it('starts a chord with its opening bracket', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));

    run(editor, START_CHORD_COMMAND, undefined);
    expect(parts(editor, 0, 2)).toEqual(['linje to[']);
  });
});

describe('retyping a chord', () => {
  it('sets the symbol, read under the view', () => {
    const editor = songEditor();
    const key = firstChordKey(editor);

    update(editor, () => $retypeChord(key, 'Dm', getChordsView(editor)));
    expect(parts(editor, 0, 1)[0]).toBe('[Dm]');

    setChordsView(editor, { transpose: 0, capo: 2, notation: 'mixed' });
    update(editor, () => $retypeChord(key, 'G', getChordsView(editor)));
    expect(parts(editor, 0, 1)[0]).toBe('[A]');
  });

  it('removes the chord for empty text, keeps it for text that is no chord', () => {
    const editor = songEditor();
    const key = firstChordKey(editor);

    update(editor, () => $retypeChord(key, 'hei', getChordsView(editor)));
    expect(parts(editor, 0, 1)[0]).toBe('[G]');

    update(editor, () => $retypeChord(key, '  ', getChordsView(editor)));
    expect(parts(editor, 0, 1)).toEqual(['Kaffen er klar']);
    expect(read(editor, () => $getNodeByKey(key))).toBeNull();
  });

  it('makes an annotation of text with a leading star', () => {
    const editor = songEditor();
    const key = firstChordKey(editor);

    update(editor, () => $retypeChord(key, '*Rolig', getChordsView(editor)));
    expect(parts(editor, 0, 1)[0]).toBe('[*Rolig]');
  });
});

describe('inserting a section', () => {
  it('adds a numbered heading and an empty line after the selected block', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));

    run(editor, INSERT_SONG_SECTION_COMMAND, 'verse');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'chorus');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'chorus');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'bridge');

    expect(blocks(editor).slice(4)).toEqual([
      '  song-section: Verse 2',
      '  song-line: ',
      '  song-section: Chorus',
      '  song-line: ',
      '  song-section: Chorus 2',
      '  song-line: ',
      '  song-section: Bridge',
      '  song-line: ',
    ]);
    expect(getSong(editor)?.sections.map((section) => section.kind)).toEqual([
      'verse',
      'verse',
      'chorus',
      'chorus',
      'bridge',
    ]);
  });

  it('uses the configured words', () => {
    const editor = songEditor(
      configExtension(ChordsExtension, { sectionLabels: { verse: 'Vers', chorus: 'Refreng' } })
    );
    update(editor, () => $selectIn([0, 2]));

    run(editor, INSERT_SONG_SECTION_COMMAND, 'verse');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'chorus');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'bridge');

    expect(
      blocks(editor)
        .filter((block) => block.includes('song-section'))
        .slice(1)
    ).toEqual(['  song-section: Vers 2', '  song-section: Refreng', '  song-section: Bridge']);
  });

  it('does nothing outside a song', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => $getRoot().selectEnd());

    expect(run(editor, INSERT_SONG_SECTION_COMMAND, 'verse')).toBe(false);
    expect(blocks(editor)).toEqual(['paragraph: ']);
  });
});

describe('inserting a song', () => {
  it('puts an empty song after the selected block', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const paragraph = $createParagraphNode().append($createTextNode('Et avsnitt'));
      $getRoot().clear().append(paragraph);
      paragraph.selectEnd();
    });

    run(editor, INSERT_SONG_COMMAND, undefined);
    expect(blocks(editor)).toEqual([
      'paragraph: Et avsnitt',
      'song',
      '  song-section: Verse 1',
      '  song-line: ',
    ]);
  });

  it('gives an empty paragraph to the song, and takes a song to insert', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => $getRoot().selectEnd());

    run(editor, INSERT_SONG_COMMAND, parseChordPro(SAMPLE_CHORDPRO));
    expect(blocks(editor)[0]).toBe('song');
    expect(getSong(editor)?.title).toBe('Ferga går klokka åtte');
    expect(read(editor, () => $getRoot().getChildrenSize())).toBe(1);
  });
});

describe('the toolbar items', () => {
  it('are contributed to the toolbar, in a group of their own', () => {
    const editor = songEditor();
    const items = getToolbarItems(editor).filter(
      (item) => item.group === 'song' || item.id === 'song'
    );

    expect(items.map((item) => [item.id, item.group, item.label])).toEqual([
      ['song', 'insert', 'Song'],
      ['chord', 'song', 'Chord'],
      ['verse', 'song', 'Verse'],
      ['chorus', 'song', 'Chorus'],
      ['bridge', 'song', 'Bridge'],
    ]);
  });

  it('are enabled where they can be used', () => {
    const editor = songEditor();
    const enabled = () =>
      Object.fromEntries(
        readToolbarState(editor)
          .filter(({ item }) => ['song', 'chord', 'verse'].includes(item.id))
          .map(({ item, enabled }) => [item.id, enabled])
      );

    update(editor, () => $selectIn([0, 1]));
    expect(enabled()).toEqual({ song: false, chord: true, verse: true });

    update(editor, () => $selectIn([0, 0]));
    expect(enabled()).toEqual({ song: false, chord: false, verse: true });

    update(editor, () => {
      const paragraph = $createParagraphNode();
      $getRoot().append(paragraph);
      paragraph.select();
    });
    expect(enabled()).toEqual({ song: true, chord: false, verse: false });
  });

  it('run their commands', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    const item = (id: string) => {
      const found = getToolbarItems(editor).find((candidate) => candidate.id === id);
      if (!found) throw new Error(`No toolbar item ${id}`);
      return found;
    };

    const runItem = (id: string) => {
      let ran = false;
      update(editor, () => {
        ran = runToolbarItem(editor, item(id));
      });
      return ran;
    };

    expect(runItem('chorus')).toBe(true);
    expect(runItem('chord')).toBe(true);
    expect(blocks(editor).slice(4)).toEqual(['  song-section: Chorus', '  song-line: [']);
    expect(runItem('song')).toBe(false);
  });
});

describe('leaving a song with the arrow keys', () => {
  const event = new KeyboardEvent('keydown');

  it('adds a paragraph after a song that ends the document, from its very end', () => {
    const editor = songEditor();

    update(editor, () => $selectIn([0, 2], 2));
    expect(run(editor, KEY_ARROW_DOWN_COMMAND, event)).toBe(false);

    update(editor, () => $selectIn([0, 2]));
    expect(run(editor, KEY_ARROW_DOWN_COMMAND, event)).toBe(true);
    expect(blocks(editor).at(-1)).toBe('paragraph: ');
    // With a block after the song there is somewhere to go.
    update(editor, () => $selectIn([0, 2]));
    expect(run(editor, KEY_ARROW_DOWN_COMMAND, event)).toBe(false);
  });

  it('adds a paragraph before a song that starts the document, from its very start', () => {
    const editor = songEditor();
    update(editor, () => $getSongNodes()[0]?.getFirstChild()?.selectStart());

    expect(run(editor, KEY_ARROW_UP_COMMAND, event)).toBe(true);
    expect(blocks(editor)[0]).toBe('paragraph: ');
  });
});

describe('a song document', () => {
  it('starts as a song with an empty first verse', () => {
    const editor = buildEditor(SongDocumentExtension);
    update(editor, () => {});

    expect(blocks(editor)).toEqual(['song', '  song-section: Verse 1', '  song-line: ']);
  });

  it('moves blocks beside the song into it, as lines', () => {
    const editor = buildEditor(SongDocumentExtension);
    update(editor, () => {
      $setSong(SONG);
      const root = $getRoot();
      root.getFirstChild()?.insertBefore($createParagraphNode().append($createTextNode('før')));
      root.append($createParagraphNode().append($createTextNode('[C]etter')));
    });

    expect(blocks(editor)).toEqual([
      'song',
      '  song-line: før',
      '  song-section: Vers 1',
      '  song-line: [G]Kaffen er klar',
      '  song-line: linje to',
      '  song-line: [C]etter',
    ]);
    expect(parts(editor, 0, 4)).toEqual(['[C]', 'etter']);
  });

  it('joins a second song onto the first', () => {
    const editor = buildEditor(SongDocumentExtension);
    update(editor, () => {
      $setSong(SONG);
    });
    run(editor, INSERT_SONG_COMMAND, parseChordPro('{title: Annen}\n[C]ny linje\n'));
    update(editor, () => {
      $getRoot().selectEnd();
    });
    run(editor, INSERT_SONG_COMMAND, parseChordPro('{title: Annen}\n[C]ny linje\n'));

    expect(read(editor, () => $getRoot().getChildrenSize())).toBe(1);
    expect(getSong(editor)?.title).toBe('');
    expect(blocks(editor).at(-1)).toBe('  song-line: [C]ny linje');
  });

  it('hides the toolbar item that inserts a song, and keeps the arrows in the song', () => {
    const editor = buildEditor(SongDocumentExtension, ToolbarExtension);
    update(editor, () => {
      $setSong(SONG);
      $selectIn([0, 2]);
    });

    expect(getToolbarItems(editor).map((item) => item.id)).not.toContain('song');
    expect(getToolbarItems(editor).map((item) => item.id)).toContain('verse');
    expect(run(editor, KEY_ARROW_DOWN_COMMAND, new KeyboardEvent('keydown'))).toBe(false);
    expect(blocks(editor)).toHaveLength(4);
  });
});
