// @vitest-environment jsdom
import { BaseExtension, configExtension } from '@eventuras/scribo-core';
import { parseChordPro } from '@eventuras/scribo-music-core/song';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  PASTE_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
} from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $getSongNodes,
  $isSongLineNode,
  $isSongSectionNode,
  $setSong,
  ChordsExtension,
  getSong,
  SongDocumentExtension,
  setChordsView,
} from './index.js';
import { $selectIn, blocks, buildEditor, parts, read, update } from './testing/editor.js';

// Every song here is made up for these tests.
const SONG = parseChordPro(
  [
    '{title: Harbour}',
    '{key: G}',
    '{start_of_verse: Verse 1}',
    '[G]Ropes on the [C]bollard',
    'lanterns on the quay',
    '{end_of_verse}',
  ].join('\n')
);

const BEFORE = [
  'song',
  '  song-section: Verse 1',
  '  song-line: [G]Ropes on the [C]bollard',
  '  song-line: lanterns on the quay',
];

const CHORUS = [
  '{title: Night ferry}',
  '{key: D}',
  '{capo: 2}',
  '{start_of_chorus: Chorus}',
  '[D]Out past the [A]breakwater',
  '{end_of_chorus}',
].join('\n');

// jsdom has neither, and Lexical's paste tells events apart by their class names.
for (const name of ['ClipboardEvent', 'DragEvent'] as const) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: { [name]: class extends Event {} }[name],
    });
  }
}

/** A clipboard event as a browser hands it to the editor, with the data given by type. */
class FakeClipboardEvent {
  readonly target = null;
  readonly clipboardData: Pick<DataTransfer, 'getData' | 'types' | 'files'>;

  constructor(data: Record<string, string>) {
    this.clipboardData = {
      getData: (type: string) => data[type] ?? '',
      types: Object.keys(data),
      files: [] as unknown as FileList,
    };
  }

  preventDefault(): void {}
}
// Named as the browser's class is, which is what Lexical compares.
Object.defineProperty(FakeClipboardEvent, 'name', { value: 'ClipboardEvent' });

function clipboardEvent(data: Record<string, string>): ClipboardEvent {
  return new FakeClipboardEvent(data) as unknown as ClipboardEvent;
}

type Editor = ReturnType<typeof buildEditor>;

/** Pastes plain text, or the data given by type, and commits it. */
function paste(editor: Editor, data: string | Record<string, string>): void {
  const event = clipboardEvent(typeof data === 'string' ? { 'text/plain': data } : data);
  update(editor, () => {
    editor.dispatchCommand(PASTE_COMMAND, event);
  });
}

function songEditor(...extensions: Parameters<typeof buildEditor>): Editor {
  const editor = buildEditor(BaseExtension, ChordsExtension, ...extensions);
  update(editor, () => {
    $setSong(SONG);
  });
  return editor;
}

const sectionKinds = (editor: Editor) =>
  read(editor, () =>
    ($getSongNodes()[0]?.getChildren() ?? [])
      .filter($isSongSectionNode)
      .map((section) => [section.getKind(), section.getTextContent()])
  );

describe('pasting ChordPro', () => {
  it('inserts the sections and lines with chords at the caret in a song', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    paste(editor, CHORUS);

    expect(blocks(editor)).toEqual([
      ...BEFORE,
      '  song-section: Chorus',
      '  song-line: [D]Out past the [A]breakwater',
    ]);
    expect(parts(editor, 0, 4)).toEqual(['[D]', 'Out past the ', '[A]', 'breakwater']);
    expect(sectionKinds(editor)).toEqual([
      ['verse', 'Verse 1'],
      ['chorus', 'Chorus'],
    ]);
  });

  it('leaves the title and the facts of the song as they are', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    paste(editor, CHORUS);

    const song = getSong(editor);
    expect(song?.title).toBe('Harbour');
    expect(song?.meta).toEqual({ key: 'G' });
  });

  it('splits the line at the caret, and keeps both halves', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 1], 'Ropes'.length));
    paste(editor, '[Em]Gulls above the [C]harbour\n[D]Out past the [G]breakwater');

    expect(blocks(editor)).toEqual([
      'song',
      '  song-section: Verse 1',
      '  song-line: [G]Ropes',
      '  song-line: [Em]Gulls above the [C]harbour',
      '  song-line: [D]Out past the [G]breakwater',
      '  song-line:  on the [C]bollard',
      '  song-line: lanterns on the quay',
    ]);
  });

  it('replaces the selected text', () => {
    const editor = songEditor();
    update(editor, () => {
      const line = $getSongNodes()[0]?.getChildAtIndex(2);
      if ($isSongLineNode(line)) line.select(0, line.getChildrenSize());
    });
    paste(editor, '[Em]Gulls above the [C]harbour\n[D]Out past the [G]breakwater');

    expect(blocks(editor)).toEqual([
      ...BEFORE.slice(0, 3),
      '  song-line: [Em]Gulls above the [C]harbour',
      '  song-line: [D]Out past the [G]breakwater',
    ]);
  });

  it('fills an empty line of a song document', () => {
    const editor = buildEditor(BaseExtension, SongDocumentExtension);
    update(editor, () => {
      $getRoot().clear().append($createParagraphNode());
    });
    expect(blocks(editor)).toEqual(['song', '  song-section: Verse 1', '  song-line: ']);
    update(editor, () => $selectIn([0, 1]));
    paste(editor, CHORUS);

    expect(blocks(editor)).toEqual([
      'song',
      '  song-section: Verse 1',
      '  song-section: Chorus',
      '  song-line: [D]Out past the [A]breakwater',
    ]);
    expect(getSong(editor)?.title).toBe('');
  });

  it('goes into the song beside a caret that stands between the blocks of the document', () => {
    const editor = buildEditor(BaseExtension, SongDocumentExtension);
    update(editor, () => {
      $setSong(SONG);
    });
    update(editor, () => {
      $getRoot().select(0, 0);
    });
    paste(editor, CHORUS);

    // Before the heading the caret was put at the start of: the verse keeps its lines.
    expect(blocks(editor)).toEqual([
      'song',
      '  song-section: Chorus',
      '  song-line: [D]Out past the [A]breakwater',
      ...BEFORE.slice(1),
    ]);
    expect(getSong(editor)?.title).toBe('Harbour');
  });

  it('puts lines pasted at the end of a section heading under it', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 0]));
    paste(editor, '[Em]Gulls above the [C]harbour\n[D]Out past the [G]breakwater');

    expect(blocks(editor)).toEqual([
      ...BEFORE.slice(0, 2),
      '  song-line: [Em]Gulls above the [C]harbour',
      '  song-line: [D]Out past the [G]breakwater',
      ...BEFORE.slice(2),
    ]);
  });

  it('makes a new song outside a song, which takes the title and the facts', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot()
        .clear()
        .append($createParagraphNode().append($createTextNode('Before')));
      $getRoot().getFirstChild()?.selectEnd();
    });
    paste(editor, CHORUS);

    expect(blocks(editor)).toEqual([
      'paragraph: Before',
      'song',
      '  song-section: Chorus',
      '  song-line: [D]Out past the [A]breakwater',
    ]);
    expect(getSong(editor)).toMatchObject({
      title: 'Night ferry',
      meta: { key: 'D', capo: 2 },
    });
  });

  it('reads the chords as typed ones are read: as shown, in the notation of the text', () => {
    const editor = songEditor();
    // Shown two semitones up: a pasted A is stored as G, as a typed one is.
    setChordsView(editor, { transpose: 2, capo: 0, notation: 'mixed' });
    update(editor, () => $selectIn([0, 2]));
    paste(editor, '[A]Gulls above the [D]harbour\n[E]Out past the [A]breakwater');
    expect(parts(editor, 0, 3)).toEqual(['[G]', 'Gulls above the ', '[C]', 'harbour']);

    // An H tells Nordic names: H is stored as B.
    setChordsView(editor, { transpose: 0, capo: 0, notation: 'english' });
    update(editor, () => $selectIn([0, 4]));
    paste(editor, '[H]Fog on the [E]water\n[A]horn in the [H7]dark');
    expect(parts(editor, 0, 5)).toEqual(['[B]', 'Fog on the ', '[E]', 'water']);
    expect(parts(editor, 0, 6)).toEqual(['[A]', 'horn in the ', '[B7]', 'dark']);
  });

  it('keeps brackets that are no chords as text, and does not make chords of them later', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    paste(editor, '[G]Gulls [sic] above the [C]harbour\n[D]Out past the breakwater');

    expect(parts(editor, 0, 3)).toEqual([
      '[G]',
      'Gulls ',
      '[sic]',
      ' above the ',
      '[C]',
      'harbour',
    ]);
  });
});

describe('pasting chords over lyrics', () => {
  it('pairs each chord line with its words, and reads the section labels', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    const text = [
      '[Verse 2]',
      'Em    C',
      'Gulls above the harbour',
      '',
      'Chorus:',
      `${'D'.padEnd('Out past the '.length)}G`,
      'Out past the breakwater',
    ].join('\n');
    paste(editor, text);

    expect(blocks(editor)).toEqual([
      ...BEFORE,
      '  song-section: Verse 2',
      '  song-line: [Em]Gulls [C]above the harbour',
      '  song-section: Chorus',
      '  song-line: [D]Out past the [G]breakwater',
    ]);
    expect(sectionKinds(editor)).toEqual([
      ['verse', 'Verse 1'],
      ['verse', 'Verse 2'],
      ['chorus', 'Chorus'],
    ]);
  });
});

describe('pasting what is no song', () => {
  it('pastes prose as text, in lines of the song', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    paste(editor, 'The ferry leaves at seven.\nBring a coat.');

    expect(blocks(editor)).toEqual([
      ...BEFORE.slice(0, 3),
      '  song-line: lanterns on the quayThe ferry leaves at seven.',
      '  song-line: Bring a coat.',
    ]);
  });

  it('pastes prose as paragraphs outside a song', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot()
        .clear()
        .append($createParagraphNode().append($createTextNode('Notes: ')));
      $getRoot().getFirstChild()?.selectEnd();
    });
    paste(editor, 'Pick option [A] for the ferry.\nOr wait for the next one.');

    expect(blocks(editor)).toEqual([
      'paragraph: Notes: Pick option [A] for the ferry.',
      'paragraph: Or wait for the next one.',
    ]);
  });

  it('pastes one line inside a line as text, read for chords as typing is', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2], 'lanterns '.length));
    paste(editor, '[Am]all along ');

    expect(blocks(editor)).toEqual([
      ...BEFORE.slice(0, 3),
      '  song-line: lanterns [Am]all along on the quay',
    ]);
    expect(parts(editor, 0, 2)).toEqual(['lanterns ', '[Am]', 'all along on the quay']);
  });

  it('leaves a copy from a Lexical editor to Lexical', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    // Lexical data of another editor: Lexical turns it down and takes the text.
    paste(editor, {
      'application/x-lexical-editor': JSON.stringify({ namespace: 'other', nodes: [] }),
      'text/plain': CHORUS,
    });

    expect(blocks(editor)).not.toContain('  song-section: Chorus');
    expect(blocks(editor)).toContain('  song-line: {start_of_chorus: Chorus}');
  });

  it('keeps a song pasted into a tab as it is written', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $setSong(parseChordPro('{start_of_tab}\ne|--0--|\n{end_of_tab}'));
    });
    update(editor, () => $selectIn([0, 1]));
    paste(editor, CHORUS);

    expect(blocks(editor)).toContain('  song-line: [D]Out past the [A]breakwater');
    expect(sectionKinds(editor)).toEqual([['tab', '']]);
  });

  it('can be switched off', () => {
    const editor = buildEditor(
      BaseExtension,
      configExtension(ChordsExtension, { pasteSongs: false })
    );
    update(editor, () => {
      $setSong(SONG);
    });
    update(editor, () => $selectIn([0, 2]));
    paste(editor, CHORUS);

    expect(sectionKinds(editor)).toEqual([['verse', 'Verse 1']]);
  });
});

describe('undoing a paste', () => {
  it('takes the whole song away in one step, and redo brings it back', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 1], 'Ropes'.length));
    const before = blocks(editor);
    paste(editor, CHORUS);
    const after = blocks(editor);
    expect(after).not.toEqual(before);

    update(editor, () => {
      editor.dispatchCommand(UNDO_COMMAND, undefined);
    });
    expect(blocks(editor)).toEqual(before);

    update(editor, () => {
      editor.dispatchCommand(REDO_COMMAND, undefined);
    });
    expect(blocks(editor)).toEqual(after);
  });
});

describe('pasting a long song', () => {
  it('stays quick', () => {
    const editor = songEditor();
    update(editor, () => $selectIn([0, 2]));
    const verse = [
      '{start_of_verse}',
      '[G]Ropes on the [C]bollard, [D]lanterns on the [G]quay',
      '[Em]gulls above the [C]harbour, [D]ferry out to [G]sea',
      '{end_of_verse}',
      '',
    ].join('\n');
    const text = verse.repeat(200);
    const start = performance.now();
    paste(editor, text);
    const took = performance.now() - start;

    expect(blocks(editor).length).toBe(BEFORE.length + 200 * 3);
    // Generous, for a slow machine: a quadratic step would take seconds.
    expect(took).toBeLessThan(2000);
  });
});
