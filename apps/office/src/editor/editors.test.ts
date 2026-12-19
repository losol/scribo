import {
  $getSongNodes,
  $isSongLineNode,
  getSong,
  setSong,
  setSongMeta,
  songOf,
  stateOfSong,
} from '@eventuras/scribo-chords';
import {
  exportJSON,
  getChecklistItems,
  getToolbarItems,
  importJSON,
  toggleChecklistItem,
} from '@eventuras/scribo-core';
import { TOGGLE_CHECKLIST_ITEM_COMMAND } from '@eventuras/scribo-core/extensions/checklist';
import { TOGGLE_LIST_COMMAND } from '@eventuras/scribo-core/extensions/list';
import { exportMarkdown, importMarkdown } from '@eventuras/scribo-core/markdown';
import { parseChordPro, SAMPLE_CHORDPRO, viewSong } from '@eventuras/scribo-music-core/song';
import { sanitizeLinkUrl } from '@eventuras/scribo-react';
import { $createParagraphNode, $createTextNode, $getRoot, PASTE_COMMAND } from 'lexical';
import { describe, expect, it } from 'vitest';

import {
  emptyNoteBody,
  emptySongBody,
  fileName,
  importChordPro,
  noteMarkdown,
  shownSongKey,
  songChordPro,
  songOfDocument,
  storedSongKey,
} from '../document/bodies';
import { headlessNoteEditor, headlessNoteReader } from './note-extension';
import { headlessSongEditor } from './song-extension';

/** Every node type in a serialized state. */
function types(node: unknown, found = new Set<string>()): Set<string> {
  if (typeof node === 'object' && node !== null) {
    const { type, children } = node as { type?: unknown; children?: unknown };
    if (typeof type === 'string') found.add(type);
    if (Array.isArray(children)) for (const child of children) types(child, found);
  }
  return found;
}

const NOTE = `## Dugnad på kaia

Ta med **hansker** og *godt humør*.

- kaffe
- vafler

1. rydde
2. male

> Ferga går klokka åtte.
`;

describe('a note to read, headless', () => {
  it('is not editable, and holds the stored note as it was', () => {
    const writer = headlessNoteEditor();
    importMarkdown(writer, `${NOTE}\n- [x] kaffe kjøpt\n- [ ] vafler\n`);
    const stored = exportJSON(writer);
    const reader = headlessNoteReader(stored);
    expect(reader.isEditable()).toBe(false);
    expect(exportJSON(reader)).toEqual(stored);
    expect(exportMarkdown(reader)).toContain('## Dugnad på kaia');
    expect(exportMarkdown(reader)).toContain('- [x] kaffe kjøpt');
    // The writer's own editor is as it was.
    expect(writer.isEditable()).toBe(true);
  });
});

describe('a note, headless', () => {
  it('is built from the extensions and round-trips its JSON', () => {
    const editor = headlessNoteEditor();
    importMarkdown(editor, NOTE);
    const json = exportJSON(editor);
    expect([...types(json.root)].sort()).toEqual(
      ['heading', 'list', 'listitem', 'paragraph', 'quote', 'root', 'text'].sort()
    );

    // Through a string, as a store keeps it, into a second editor.
    const second = headlessNoteEditor();
    importJSON(second, JSON.stringify(json));
    expect(exportJSON(second)).toEqual(json);
    expect(exportMarkdown(second).trim()).toBe(NOTE.trim());
  });

  it('starts as one empty paragraph', () => {
    const body = emptyNoteBody();
    expect(body.root.children).toHaveLength(1);
    expect(body.root.children[0]?.type).toBe('paragraph');
    const editor = headlessNoteEditor();
    importJSON(editor, body);
    expect(exportJSON(editor)).toEqual(body);
  });

  it('exports as Markdown under its title', () => {
    const editor = headlessNoteEditor();
    importMarkdown(editor, NOTE);
    const markdown = noteMarkdown({ title: 'Dugnad', body: exportJSON(editor) });
    expect(markdown).toBe(`# Dugnad\n\n${NOTE.trim()}\n`);
    expect(noteMarkdown({ title: 'Tomt', body: emptyNoteBody() })).toBe('# Tomt\n');
  });
});

describe('a checklist in a note', () => {
  const LIST = `- [ ] hansker\n- [x] kaffe\n- [ ] vafler`;

  it('comes in from Markdown, goes out as Markdown, and is in the download', () => {
    const editor = headlessNoteEditor();
    importMarkdown(editor, `Til dugnaden:\n\n${LIST}\n\n- en vanlig prikk`);
    const body = exportJSON(editor);
    expect(getChecklistItems(body)).toEqual([
      { index: 0, checked: false, text: 'hansker' },
      { index: 1, checked: true, text: 'kaffe' },
      { index: 2, checked: false, text: 'vafler' },
    ]);
    expect(noteMarkdown({ title: 'Dugnad', body })).toBe(
      `# Dugnad\n\nTil dugnaden:\n\n${LIST}\n\n- en vanlig prikk\n`
    );
  });

  it("is made by the toolbar's item, and an item is ticked by its command", () => {
    const editor = headlessNoteEditor();
    expect(getToolbarItems(editor).map((item) => item.id)).toContain('check');
    editor.update(
      () => {
        const paragraph = $createParagraphNode().append($createTextNode('kaffe'));
        $getRoot().clear().append(paragraph);
        paragraph.selectEnd();
      },
      { discrete: true }
    );
    // A command's update is committed later; a discrete one is committed at once.
    const run = (work: () => void) => editor.update(work, { discrete: true });
    run(() => editor.dispatchCommand(TOGGLE_LIST_COMMAND, 'check'));
    expect(getChecklistItems(exportJSON(editor))).toEqual([
      { index: 0, checked: false, text: 'kaffe' },
    ]);
    run(() => editor.dispatchCommand(TOGGLE_CHECKLIST_ITEM_COMMAND, undefined));
    expect(exportMarkdown(editor).trim()).toBe('- [x] kaffe');
    run(() => editor.dispatchCommand(TOGGLE_CHECKLIST_ITEM_COMMAND, undefined));
    expect(exportMarkdown(editor).trim()).toBe('- [ ] kaffe');
  });

  it('is stored as its ticks, and loads again with them', () => {
    const editor = headlessNoteEditor();
    importMarkdown(editor, LIST);
    const ticked = toggleChecklistItem(exportJSON(editor), 0);
    const second = headlessNoteEditor();
    importJSON(second, JSON.stringify(ticked));
    expect(exportMarkdown(second).trim()).toBe('- [x] hansker\n- [x] kaffe\n- [ ] vafler');
    // The classes the stylesheet draws the boxes by.
    expect(second._config.theme.list).toMatchObject({
      checklist: 'office-checklist',
      listitemChecked: 'office-checked',
      listitemUnchecked: 'office-unchecked',
    });
  });
});

describe('a link in a note', () => {
  it('has its item in the toolbar, and keeps its address through JSON and Markdown', () => {
    const editor = headlessNoteEditor();
    expect(getToolbarItems(editor).map((item) => item.id)).toContain('link');
    importMarkdown(editor, 'Se [fergetidene](https://example.com/ferge) først.');
    const second = headlessNoteEditor();
    importJSON(second, JSON.stringify(exportJSON(editor)));
    expect(exportMarkdown(second).trim()).toBe(
      'Se [fergetidene](https://example.com/ferge) først.'
    );
  });

  it('takes only addresses that are safe to follow, as the link editor does', () => {
    expect(sanitizeLinkUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(sanitizeLinkUrl('example.com/ferge')).toBe('https://example.com/ferge');
    expect(sanitizeLinkUrl('kari@example.com')).toBe('mailto:kari@example.com');
    expect(sanitizeLinkUrl('tel:+4712345678')).toBe('tel:+4712345678');
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<b>x</b>',
      'file:///etc/passwd',
      '/relativ',
      'to ord',
      '',
    ]) {
      expect(sanitizeLinkUrl(bad), bad).toBeNull();
    }
  });
});

describe('a song, headless', () => {
  it('is built from the extensions and round-trips its JSON', () => {
    const song = parseChordPro(SAMPLE_CHORDPRO);
    const editor = headlessSongEditor();
    setSong(editor, song);
    const json = exportJSON(editor);
    expect([...types(json.root)]).toEqual(
      expect.arrayContaining(['song', 'song-section', 'song-line', 'chord'])
    );

    const second = headlessSongEditor();
    importJSON(second, JSON.stringify(json));
    expect(exportJSON(second)).toEqual(json);
    expect(getSong(second)).toEqual(song);
    // And with no editor at all, straight on the stored JSON.
    expect(songOf(JSON.parse(JSON.stringify(json)))).toEqual(song);
  });

  it('makes a chord of [Am] typed in a line', () => {
    const editor = headlessSongEditor();
    importJSON(editor, emptySongBody('Kafeen', 'Vers 1'));
    editor.update(
      () => {
        const line = $getSongNodes()[0]?.getChildren().find($isSongLineNode);
        line?.append($createTextNode('[Am]Kaffen er varm på ka[D]feen'));
      },
      { discrete: true }
    );
    const song = getSong(editor);
    expect(song?.sections[0]).toEqual({
      kind: 'verse',
      label: 'Vers 1',
      lines: [
        [
          { chord: 'Am', text: 'Kaffen er varm på ka' },
          { chord: 'D', text: 'feen' },
        ],
      ],
    });
  });

  it('makes a pasted song into sections and chords, not text', () => {
    const editor = headlessSongEditor();
    importJSON(editor, emptySongBody('Kaia', 'Vers 1'));
    editor.update(
      () => {
        const line = $getSongNodes()[0]?.getChildren().find($isSongLineNode);
        line?.selectStart();
      },
      { discrete: true }
    );
    const pasted =
      '{start_of_chorus}\n[G]Ferga legger [D]til\n[C]Måkene skrik[G]er\n{end_of_chorus}';
    const event = {
      clipboardData: { getData: (type: string) => (type === 'text/plain' ? pasted : '') },
      preventDefault: () => {},
      target: null,
    } as unknown as ClipboardEvent;
    let handled = false;
    editor.update(
      () => {
        handled = editor.dispatchCommand(PASTE_COMMAND, event);
      },
      { discrete: true }
    );
    expect(handled).toBe(true);
    const sections = getSong(editor)?.sections ?? [];
    const chorus = sections.find((section) => section.kind === 'chorus');
    expect(chorus?.lines).toEqual([
      [
        { chord: 'G', text: 'Ferga legger ' },
        { chord: 'D', text: 'til' },
      ],
      [
        { chord: 'C', text: 'Måkene skrik' },
        { chord: 'G', text: 'er' },
      ],
    ]);
  });

  it('keeps the document one song, with the given words for a new verse', () => {
    const editor = headlessSongEditor({ verse: 'Vers' });
    editor.update(() => $getRoot().clear(), { discrete: true });
    expect(getSong(editor)?.sections.map((section) => section.label)).toEqual(['Vers 1']);
  });

  it('does not store the view: transposing leaves the JSON as it was', () => {
    const body = importChordPro(SAMPLE_CHORDPRO, 'Uten tittel');
    if (!body.ok) throw new Error(body.reason);
    const before = JSON.stringify(body.body);
    const song = songOf(body.body);
    if (!song) throw new Error('no song');
    const shown = viewSong(song, { transpose: 2, capo: 0, notation: 'mixed' });
    expect(shown.sections[0]?.lines[0]?.[0]?.chord).toBe('A');
    expect(JSON.stringify(body.body)).toBe(before);
  });

  it('goes out as ChordPro and comes back as the same body', () => {
    const first = importChordPro(SAMPLE_CHORDPRO, 'Uten tittel');
    if (!first.ok) throw new Error(first.reason);
    expect(first.title).toBe('Ferga går klokka åtte');
    const chordPro = songChordPro(first);
    expect(chordPro).toContain('{title: Ferga går klokka åtte}');
    expect(chordPro).toContain('[G]Ferga går klokka [D]åtte');
    const second = importChordPro(chordPro, 'Uten tittel');
    expect(second).toEqual(first);
  });

  it("lets the document's title win over the song node's", () => {
    const made = importChordPro(SAMPLE_CHORDPRO, 'Uten tittel');
    if (!made.ok) throw new Error(made.reason);
    const renamed = { title: 'Siste ferge', body: made.body };
    expect(songOfDocument(renamed)?.title).toBe('Siste ferge');
    expect(songChordPro(renamed)).toContain('{title: Siste ferge}');
  });

  it('reads H as B natural, asks about a bare B, and refuses an empty file', () => {
    const nordic = importChordPro('{title: Kaia}\n[H7]Regn over [Em]kaia', 'x');
    expect(nordic).toMatchObject({ ok: true, notation: 'nordic' });
    if (nordic.ok) expect(songOf(nordic.body)?.sections[0]?.lines[0]?.[0]?.chord).toBe('B7');

    const bare = '[B]Måka sitter [E]stille';
    expect(importChordPro(bare, 'x')).toEqual({ ok: false, reason: 'ambiguous-b' });
    const asNordic = importChordPro(bare, 'Måka', 'nordic');
    expect(asNordic).toMatchObject({ ok: true, title: 'Måka' });
    if (asNordic.ok) expect(songOf(asNordic.body)?.sections[0]?.lines[0]?.[0]?.chord).toBe('Bb');

    expect(importChordPro('{title: Bare en tittel}\n', 'x')).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(importChordPro('', 'x')).toEqual({ ok: false, reason: 'empty' });
  });
});

describe("a song's key", () => {
  it('asks about a B that is only the key, as about a B chord', () => {
    // Nordic: the key of B is B flat, and Gm and F tell nothing.
    const text = '{title: Regn}\n{key: B}\n[Gm]Regnet fyller [F]kaia';
    expect(importChordPro(text, 'x')).toEqual({ ok: false, reason: 'ambiguous-b' });
    const nordic = importChordPro(text, 'x', 'nordic');
    const english = importChordPro(text, 'x', 'english');
    expect(nordic.ok && songOf(nordic.body)?.meta.key).toBe('Bb');
    expect(english.ok && songOf(english.body)?.meta.key).toBe('B');
    // A key that says which it is needs no question.
    expect(importChordPro('{key: Bb}\n[Gm]Regn', 'x')).toMatchObject({
      ok: true,
      notation: 'english',
    });
    expect(importChordPro('{key: Hm}\n[G]Regn', 'x')).toMatchObject({
      ok: true,
      notation: 'nordic',
    });
    expect(importChordPro('{key: Bm}\n[G]Regn', 'x')).toEqual({ ok: false, reason: 'ambiguous-b' });
  });

  it('is stored in English names, read in the notation the song is shown in', () => {
    expect(storedSongKey('Hm', 'mixed')).toBe('Bm');
    expect(storedSongKey('H', 'nordic')).toBe('B');
    expect(storedSongKey('B', 'nordic')).toBe('Bb');
    expect(storedSongKey('B', 'mixed')).toBe('Bb');
    expect(storedSongKey('Bb', 'mixed')).toBe('Bb');
    expect(storedSongKey('B', 'english')).toBe('B');
    expect(storedSongKey(' am ', 'mixed')).toBe('Am');
    expect(storedSongKey('F#m', 'mixed')).toBe('F#m');
    expect(storedSongKey('B-dur', 'nordic')).toBe('Bb');
  });

  it('is not stored when it is no key', () => {
    expect(storedSongKey('', 'mixed')).toBe('');
    for (const typed of ['X', 'Hm7', 'G/B', 'blues', '*Rolig'])
      expect(storedSongKey(typed, 'mixed'), typed).toBeNull();
  });

  it("is shown in the song's notation, untransposed", () => {
    expect(shownSongKey('Bm', 'mixed')).toBe('Hm');
    expect(shownSongKey('Bb', 'nordic')).toBe('B');
    expect(shownSongKey('Bb', 'mixed')).toBe('Bb');
    expect(shownSongKey('B', 'english')).toBe('B');
    for (const notation of ['mixed', 'nordic', 'english'] as const) {
      for (const key of ['B', 'Bb', 'Bm', 'Bbm', 'F#m', 'C']) {
        expect(storedSongKey(shownSongKey(key, notation), notation), `${key} in ${notation}`).toBe(
          key
        );
      }
    }
  });

  it('survives ChordPro out and in when typed as Hm', () => {
    const made = importChordPro('{title: Kaia}\n[H7]Regn over [Em]kaia', 'x');
    if (!made.ok) throw new Error(made.reason);
    const song = songOf(made.body);
    if (!song) throw new Error('no song');
    const key = storedSongKey('Hm', 'mixed');
    const body = stateOfSong({ ...song, meta: { ...song.meta, key: key ?? undefined } });
    const chordPro = songChordPro({ title: 'Kaia', body });
    expect(chordPro).toContain('{key: Bm}');
    const again = importChordPro(chordPro, 'x', 'english');
    expect(again.ok && songOf(again.body)?.sections[0]?.lines[0]?.[0]?.chord).toBe('B7');
  });
});

describe('what the page writes to the song', () => {
  it('sets the key and the title in one step each, and takes a key away with nothing typed', () => {
    const editor = headlessSongEditor();
    importJSON(editor, emptySongBody('Uten tittel', 'Vers 1'));
    expect(setSongMeta(editor, { key: storedSongKey('hm', 'mixed') || null })).toBe(true);
    setSongMeta(editor, { title: 'Kaffe på kaia' });
    expect(getSong(editor)).toMatchObject({ title: 'Kaffe på kaia', meta: { key: 'Bm' } });
    setSongMeta(editor, { key: storedSongKey('', 'mixed') || null });
    expect(getSong(editor)?.meta).toEqual({});
    expect(getSong(editor)?.title).toBe('Kaffe på kaia');
  });

  it('asks about a B that stands in the key alone', () => {
    const text = '{title: Regn}\n{key: B}\n[Gm]Regn over [F]kaia';
    expect(importChordPro(text, 'x')).toEqual({ ok: false, reason: 'ambiguous-b' });
    const nordic = importChordPro(text, 'x', 'nordic');
    const english = importChordPro(text, 'x', 'english');
    expect(nordic.ok && songOf(nordic.body)?.meta.key).toBe('Bb');
    expect(english.ok && songOf(english.body)?.meta.key).toBe('B');
  });

  it('finds no song in directives, blank lines or comments alone', () => {
    for (const text of ['{title: Bare en tittel}\n{key: G}', '\n\n  \n', '# en kommentar\n']) {
      expect(importChordPro(text, 'x'), JSON.stringify(text)).toEqual({
        ok: false,
        reason: 'empty',
      });
    }
  });
});

describe('a body that is not what it should be', () => {
  it('gives no song, and does not throw', () => {
    for (const none of [
      null,
      7,
      'tekst',
      {},
      { root: null },
      { root: { type: 'root', children: [{ type: 'paragraph', children: [] }] } },
    ]) {
      expect(songOfDocument({ title: 'A', body: none as never }), JSON.stringify(none)).toBeNull();
      expect(songChordPro({ title: 'A', body: none as never })).toBe('');
    }
  });

  it('reads what it can of a damaged song, and does not throw', () => {
    const broken = {
      root: {
        type: 'root',
        children: [
          null,
          {
            type: 'song',
            children: [
              { type: 'song-line', children: [7] },
              { type: 'song-section', kind: 'outro', label: 9 },
            ],
          },
        ],
      },
    };
    const song = songOfDocument({ title: 'A', body: broken as never });
    expect(song).toMatchObject({ title: 'A', meta: {} });
    expect(
      song?.sections.every((section) =>
        ['verse', 'chorus', 'bridge', 'tab', 'other'].includes(section.kind)
      )
    ).toBe(true);
    expect(() => songChordPro({ title: 'A', body: broken as never })).not.toThrow();
  });
});

describe('file names', () => {
  it('are made from the title', () => {
    expect(fileName('Ferga går klokka åtte', 'cho')).toBe('Ferga-gar-klokka-atte.cho');
    expect(fileName('Blåbærsyltetøy på kafé', 'md')).toBe('Blabaersyltetoy-pa-kafe.md');
    expect(fileName('a/b: "c"?', 'md')).toBe('a-b-c.md');
    expect(fileName('  ', 'md')).toBe('loskontoret.md');
  });
});
