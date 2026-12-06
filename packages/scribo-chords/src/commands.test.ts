// @vitest-environment jsdom
import {
  BaseExtension,
  configExtension,
  getToolbarItems,
  readToolbarState,
  runToolbarItem,
  ToolbarExtension,
} from '@eventuras/scribo-core';
import { formatChordPro, parseChordPro, SAMPLE_CHORDPRO } from '@eventuras/scribo-music-core/song';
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
  $createChordNode,
  $createSongLineNode,
  $createSongSectionNode,
  $getSongNodes,
  $isChordNode,
  $isSongSectionNode,
  $retypeChord,
  $setSong,
  ChordsExtension,
  getChordsView,
  getSectionLabels,
  getSectionLabelsSignal,
  getSong,
  INSERT_CHORD_COMMAND,
  INSERT_SONG_COMMAND,
  INSERT_SONG_SECTION_COMMAND,
  SongDocumentExtension,
  START_CHORD_COMMAND,
  setChordsView,
  setSectionLabels,
} from './index.js';
import { $selectIn, blocks, buildEditor, parts, read, run, update } from './testing/editor.js';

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

  it('takes new words at run time, without a new editor', () => {
    const editor = songEditor(
      configExtension(ChordsExtension, { sectionLabels: { verse: 'Vers', chorus: 'Refreng' } })
    );
    update(editor, () => $selectIn([0, 2]));
    expect(getSectionLabels(editor)).toEqual({
      verse: 'Vers',
      chorus: 'Refreng',
      bridge: 'Bridge',
      tab: 'Tab',
    });

    run(editor, INSERT_SONG_SECTION_COMMAND, 'chorus');
    const before = JSON.stringify(editor.getEditorState().toJSON());
    // Given words replace the current ones one by one.
    setSectionLabels(editor, { chorus: 'Chorus', bridge: 'Bro' });
    // Words are not part of the document: nothing was written.
    expect(JSON.stringify(editor.getEditorState().toJSON())).toBe(before);
    run(editor, INSERT_SONG_SECTION_COMMAND, 'chorus');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'bridge');
    run(editor, INSERT_SONG_SECTION_COMMAND, 'verse');

    expect(getSectionLabels(editor)).toEqual({
      verse: 'Vers',
      chorus: 'Chorus',
      bridge: 'Bro',
      tab: 'Tab',
    });
    expect(getSectionLabelsSignal(editor).peek()).toBe(getSectionLabels(editor));
    expect(
      blocks(editor)
        .filter((block) => block.includes('song-section'))
        .slice(1)
    ).toEqual([
      '  song-section: Refreng',
      '  song-section: Chorus 2',
      '  song-section: Bro',
      '  song-section: Vers 2',
    ]);
  });

  it('tells its listeners of new words, and only of new ones', () => {
    const editor = songEditor();
    const seen: string[] = [];
    const stop = getSectionLabelsSignal(editor).subscribe((labels) => seen.push(labels.verse));
    setSectionLabels(editor, { verse: 'Verse' });
    setSectionLabels(editor, { verse: 'Vers' });
    setSectionLabels(editor, (current) => ({ ...current, verse: 'Strofe' }));
    setSectionLabels(editor, {});
    stop();
    expect(seen).toEqual(['Verse', 'Vers', 'Strofe']);
  });

  it('names the first verse of an emptied song document by the words of the moment', () => {
    const editor = buildEditor(BaseExtension, SongDocumentExtension);
    setSectionLabels(editor, { verse: 'Vers' });
    update(editor, () => {
      $getRoot().clear();
    });
    expect(blocks(editor)).toEqual(['song', '  song-section: Vers 1', '  song-line: ']);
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

describe('a tab section', () => {
  const TAB = parseChordPro(
    [
      '{key: G}',
      '{start_of_tab: Intro}',
      'e|--0--[Am]--3--|',
      '{end_of_tab}',
      '{start_of_verse}',
      '[G]Kaffen',
      '{end_of_verse}',
    ].join('\n')
  );

  function tabEditor() {
    const editor = buildEditor(BaseExtension, ChordsExtension, ToolbarExtension);
    update(editor, () => {
      $setSong(TAB);
    });
    return editor;
  }

  it('keeps brackets in its lines as text, so nothing is lost on the way out', () => {
    const editor = tabEditor();

    expect(parts(editor, 0, 1)).toEqual(['e|--0--[Am]--3--|']);
    expect(getSong(editor)).toEqual(TAB);

    // Typed, too.
    update(editor, () => {
      const text = $getRoot().getAllTextNodes()[1];
      text?.setTextContent('e|--[C]--|');
    });
    expect(parts(editor, 0, 1)).toEqual(['e|--[C]--|']);
    expect(getSong(editor)?.sections[0]?.lines).toEqual([[{ text: 'e|--[C]--|' }]]);
    // A line of the verse after it still takes chords.
    expect(parts(editor, 0, 3)).toEqual(['[G]', 'Kaffen']);
  });

  it('takes no chord from the command, the palette or the toolbar', () => {
    const editor = tabEditor();
    update(editor, () => $selectIn([0, 1], 3));

    expect(run(editor, INSERT_CHORD_COMMAND, 'Am')).toBe(false);
    expect(parts(editor, 0, 1)).toEqual(['e|--0--[Am]--3--|']);
    const chord = readToolbarState(editor).find(({ item }) => item.id === 'chord');
    expect(chord?.enabled).toBe(false);

    // Nor from its heading, which would send the chord to the line below.
    update(editor, () => $selectIn([0, 0]));
    expect(run(editor, INSERT_CHORD_COMMAND, 'Am')).toBe(false);
    expect(parts(editor, 0, 1)).toEqual(['e|--0--[Am]--3--|']);
  });
});

describe('inserting a song with the selection on the root', () => {
  function rootEditor(offset: number) {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      const root = $getRoot().clear();
      root.append(
        $createParagraphNode().append($createTextNode('one')),
        $createParagraphNode().append($createTextNode('two'))
      );
      root.select(offset, offset);
    });
    return editor;
  }
  const tops = (editor: ReturnType<typeof rootEditor>) =>
    blocks(editor).filter((line) => !line.startsWith(' '));

  it('puts the song before the first block at offset 0', () => {
    const editor = rootEditor(0);
    run(editor, INSERT_SONG_COMMAND, undefined);
    expect(tops(editor)).toEqual(['song', 'paragraph: one', 'paragraph: two']);
  });

  it('puts the song at the offset elsewhere', () => {
    const middle = rootEditor(1);
    run(middle, INSERT_SONG_COMMAND, undefined);
    expect(tops(middle)).toEqual(['paragraph: one', 'song', 'paragraph: two']);

    const end = rootEditor(2);
    run(end, INSERT_SONG_COMMAND, undefined);
    expect(tops(end)).toEqual(['paragraph: one', 'paragraph: two', 'song']);
  });
});

describe('lines that come under a tab heading', () => {
  const VERSE = parseChordPro(
    '{start_of_verse}\n[G]Kaffen er [D]klar\n{end_of_verse}\n{start_of_chorus}\n[C]Ja\n{end_of_chorus}\n'
  );
  function verseEditor() {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $setSong(VERSE);
    });
    return editor;
  }
  const chorus = [[{ chord: 'C', text: 'Ja' }]];

  it('keep their chords as bracket text when the section is made a tab', () => {
    const editor = verseEditor();
    update(editor, () => {
      const heading = $getSongNodes()[0]?.getFirstChild();
      if ($isSongSectionNode(heading)) heading.setKind('tab');
    });

    expect(parts(editor, 0, 1)).toEqual(['[G]Kaffen er [D]klar']);
    expect(getSong(editor)?.sections).toEqual([
      { kind: 'tab', lines: [[{ text: '[G]Kaffen er [D]klar' }]] },
      { kind: 'chorus', lines: chorus },
    ]);
    expect(formatChordPro(getSong(editor) ?? VERSE)).toContain('\n[G]Kaffen er [D]klar\n');
  });

  it('keep them when a tab heading is put above them, down to the next heading', () => {
    const editor = verseEditor();
    update(editor, () => {
      const line = $getSongNodes()[0]?.getChildAtIndex(1);
      line?.insertBefore($createSongSectionNode('tab'));
    });

    expect(parts(editor, 0, 2)).toEqual(['[G]Kaffen er [D]klar']);
    expect(parts(editor, 0, 4)).toEqual(['[C]', 'Ja']);
    expect(getSong(editor)?.sections.at(-1)?.lines).toEqual(chorus);
  });

  it('keep them when the heading that parted them from a tab is removed', () => {
    const editor = verseEditor();
    update(editor, () => {
      const song = $getSongNodes()[0];
      song?.getFirstChild()?.insertBefore($createSongSectionNode('tab'));
    });
    expect(parts(editor, 0, 2)).toEqual(['[G]', 'Kaffen er ', '[D]', 'klar']);

    update(editor, () => $getSongNodes()[0]?.getChildAtIndex(1)?.remove());
    expect(parts(editor, 0, 1)).toEqual(['[G]Kaffen er [D]klar']);
  });

  it('keep them when a line with chords is put into a tab', () => {
    const editor = verseEditor();
    update(editor, () => {
      const song = $getSongNodes()[0];
      const heading = $createSongSectionNode('tab');
      song?.getFirstChild()?.insertBefore(heading);
      // As a paste does: a line, and a chord into a line that is there.
      const pasted = $createSongLineNode().append($createChordNode('Am'), $createTextNode('x'));
      heading.insertAfter(pasted);
    });
    expect(parts(editor, 0, 1)).toEqual(['[Am]x']);

    update(editor, () => {
      const line = $getSongNodes()[0]?.getChildAtIndex(1);
      if ($isElementNode(line)) line.append($createChordNode('E7'));
    });
    expect(parts(editor, 0, 1)).toEqual(['[Am]x[E7]']);
  });
});
