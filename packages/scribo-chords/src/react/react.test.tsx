// @vitest-environment jsdom
import { BaseExtension } from '@eventuras/scribo-core';
import { parseChordPro, type Song } from '@eventuras/scribo-music-core/song';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  type AnyLexicalExtensionArgument,
  configExtension,
  defineExtension,
  type LexicalEditor,
} from 'lexical';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ChordsExtension,
  getSectionLabels,
  SongDocumentExtension,
  setChordsView,
  setSectionLabels,
} from '../extension.js';
import { $isSongLineNode } from '../nodes.js';
import { $getSongNodes, getSong, setSong } from '../songs.js';
import {
  ChordPalette,
  ChordsLabelsContext,
  ChordsReactExtension,
  ChordsViewControls,
  PlayMode,
  paletteChords,
  SectionButtons,
  SongReader,
  scrollSpeed,
  useSong,
  ViewControls,
  wordGroups,
} from './index.js';

afterEach(cleanup);

// jsdom has no layout; Lexical asks for these when it scrolls to the selection.
if (typeof Range !== 'undefined' && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
}

// Made up for these tests.
const SONG: Song = parseChordPro(
  [
    '{title: Tide table}',
    '{artist: The Test Band}',
    '{key: G}',
    '{tempo: 90}',
    '{start_of_verse: Verse 1}',
    '[G]Boats come [D]in at [Em]seven',
    '[C]Nets are [B7]dry by [G]noon',
    '{end_of_verse}',
    '{start_of_chorus}',
    '{comment: Softly}',
    'No chords on this line',
    'Har[C]bour',
    '{end_of_chorus}',
    '{chorus}',
  ].join('\n')
);

async function mount(dependencies: AnyLexicalExtensionArgument[], children?: ReactNode) {
  let editor: LexicalEditor | undefined;
  const Capture = () => {
    editor = useLexicalComposerContext()[0];
    return null;
  };
  const extension = defineExtension({ name: '[test]', dependencies });
  const view = render(
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      {children}
      <ContentEditable />
      <Capture />
    </LexicalExtensionComposer>
  );
  await act(async () => {});
  if (!editor) throw new Error('The editor was not captured');
  return { editor, container: view.container };
}

const EDITOR = [BaseExtension, SongDocumentExtension, ChordsReactExtension];

async function mountSong(children?: ReactNode) {
  const mounted = await mount(EDITOR, children);
  await act(async () => setSong(mounted.editor, SONG));
  return mounted;
}

function chips(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.scribo-chords-chip')].map((chip) => chip.textContent);
}

const stored = (editor: LexicalEditor) => JSON.stringify(editor.getEditorState().toJSON());

describe('the chord chip', () => {
  it('draws every chord of the editor as a chip, in the default notation', async () => {
    const { container } = await mountSong();
    // B natural is shown as H by default; Softly is an annotation.
    expect(chips(container)).toEqual(['G', 'D', 'Em', 'C', 'H7', 'G', 'Softly', 'C']);
    expect(container.querySelector('[data-annotation] .scribo-chords-chip')?.textContent).toBe(
      'Softly'
    );
    expect(container.querySelectorAll('.scribo-chords-chord').length).toBe(8);
  });

  it('follows the view settings and leaves the stored document as it is', async () => {
    const { editor, container } = await mountSong();
    const before = stored(editor);

    await act(async () => setChordsView(editor, { transpose: 2, capo: 0, notation: 'english' }));
    expect(chips(container)).toEqual(['A', 'E', 'F#m', 'D', 'C#7', 'A', 'Softly', 'D']);

    await act(async () => setChordsView(editor, { transpose: 0, capo: 2, notation: 'nordic' }));
    // Capo 2 on a song in G: the shapes of F, with B flat written B.
    expect(chips(container)).toEqual(['F', 'C', 'Dm', 'B', 'A7', 'F', 'Softly', 'B']);

    expect(stored(editor)).toBe(before);
  });

  it('edits a chord in place, reading what is typed the way it is shown', async () => {
    const { editor, container } = await mountSong();
    await act(async () => setChordsView(editor, { transpose: 2, capo: 0, notation: 'nordic' }));

    const first = container.querySelector('.scribo-chords-chip') as HTMLElement;
    expect(first.textContent).toBe('A');
    await act(async () => fireEvent.click(first));
    const input = screen.getByRole('textbox', { name: 'Chord' }) as HTMLInputElement;
    expect(input.value).toBe('A');
    // H in nordic notation is B natural; two semitones down it is stored as A.
    await act(async () => {
      fireEvent.change(input, { target: { value: 'Hm' } });
    });
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Chord' }), { key: 'Enter' });
    });

    expect(getSong(editor)?.sections[0]?.lines[0]?.[0]).toEqual({
      chord: 'Am',
      text: 'Boats come ',
    });
    expect(chips(container)[0]).toBe('Hm');
  });

  it('keeps the keys typed in its field from the editor around it', async () => {
    const { editor, container } = await mountSong();
    const reached: string[] = [];
    editor.getRootElement()?.addEventListener('keydown', (event) => reached.push(event.key));
    const lines = () => container.querySelectorAll('.scribo-chords-line').length;
    const before = lines();

    await act(async () =>
      fireEvent.click(container.querySelector('.scribo-chords-chip') as Element)
    );
    const field = screen.getByRole('textbox', { name: 'Chord' });
    await act(async () => {
      fireEvent.change(field, { target: { value: 'Am' } });
    });
    await act(async () => {
      fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
      fireEvent.keyDown(field, { key: 'Enter' });
    });

    // Enter set the chord; it did not also break the line the chord is in.
    expect(reached).toEqual([]);
    expect(lines()).toBe(before);
    expect(chips(container)[0]).toBe('Am');
  });

  it('leaves a chord that was not retyped as it is stored', async () => {
    const { editor, container } = await mountSong();
    // Shown one semitone down, the stored D is a C# that could be read back as Db.
    await act(async () => setChordsView(editor, { transpose: -1, capo: 0, notation: 'english' }));
    const before = stored(editor);

    await act(async () =>
      fireEvent.click(container.querySelectorAll('.scribo-chords-chip')[1] as Element)
    );
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Chord' }), { key: 'Enter' });
    });

    expect(screen.queryByRole('textbox', { name: 'Chord' })).toBeNull();
    expect(stored(editor)).toBe(before);
  });

  it('removes a chord whose text is cleared, and keeps the old one on Escape', async () => {
    const { editor, container } = await mountSong();
    const chip = () => container.querySelector('.scribo-chords-chip') as HTMLElement;

    await act(async () => fireEvent.click(chip()));
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Chord' }), { target: { value: 'F' } });
    });
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Chord' }), { key: 'Escape' });
    });
    expect(chips(container)[0]).toBe('G');

    await act(async () => fireEvent.click(chip()));
    await act(async () => {
      fireEvent.change(screen.getByRole('textbox', { name: 'Chord' }), { target: { value: '' } });
    });
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'Chord' }), { key: 'Enter' });
    });
    expect(getSong(editor)?.sections[0]?.lines[0]?.[0]).toEqual({ text: 'Boats come ' });
    expect(chips(container)[0]).toBe('D');
  });

  it('is not a button in an editor that is read only', async () => {
    const { editor, container } = await mountSong();
    await act(async () => editor.setEditable(false));

    const first = container.querySelector('.scribo-chords-chip') as HTMLElement;
    expect(first.getAttribute('role')).toBeNull();
    await act(async () => fireEvent.click(first));
    expect(screen.queryByRole('textbox', { name: 'Chord' })).toBeNull();
  });

  it('takes its words from the labels context', async () => {
    const sections = { verse: 'Vers', chorus: 'Refreng', bridge: 'Bro', tab: 'Tab' };
    await mount(
      EDITOR,
      <ChordsLabelsContext value={{ sections, newSection: 'Ny del' }}>
        <SectionButtons />
      </ChordsLabelsContext>
    );
    expect(
      within(screen.getByRole('group', { name: 'Ny del' }))
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['+ Vers', '+ Refreng', '+ Bro']);
  });
});

describe('the pieces of a song toolbar', () => {
  it('offers the chords of the key the song is shown in', async () => {
    const { editor } = await mountSong(<ChordPalette />);
    const palette = () =>
      within(screen.getByRole('group', { name: /^Chords in/ }))
        .getAllByRole('button')
        .map((button) => button.textContent);

    expect(palette()).toEqual(['GI', 'Amii', 'Hmiii', 'CIV', 'DV', 'Emvi', 'F#dimvii°']);

    await act(async () => setChordsView(editor, { transpose: 3, capo: 0, notation: 'nordic' }));
    // G moved three semitones is B flat, which nordic notation writes B.
    expect(palette()).toEqual(['BI', 'Cmii', 'Dmiii', 'EbIV', 'FV', 'Gmvi', 'Adimvii°']);
    expect(screen.getByRole('group', { name: 'Chords in B' })).toBeTruthy();
  });

  it('gives the chords of a key under a view', () => {
    expect(
      paletteChords('Am', { transpose: 0, capo: 0, notation: 'english' }).map((c) => c.symbol)
    ).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G']);
    expect(paletteChords('nothing', { transpose: 0, capo: 0, notation: 'english' })).toEqual([]);
  });

  it('inserts a palette chord at the selection, stored at the sounding pitch', async () => {
    const { editor } = await mountSong(<ChordPalette />);
    await act(async () => setChordsView(editor, { transpose: 2, capo: 0, notation: 'english' }));
    await act(async () => {
      editor.update(
        () => {
          $getSongNodes()[0]?.getChildren().find($isSongLineNode)?.selectEnd();
        },
        { discrete: true }
      );
    });

    // The palette shows the key of A; its fourth chord, D, is stored as C.
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^D\s*IV$/ })));

    expect(getSong(editor)?.sections[0]?.lines[0]?.at(-1)).toEqual({ chord: 'C', text: '' });
  });

  it('draws no palette for a song without a key', async () => {
    const { editor, container } = await mount(EDITOR, <ChordPalette />);
    await act(async () => setSong(editor, { ...SONG, meta: {} }));
    expect(container.querySelector('.scribo-chords-palette')).toBeNull();
  });

  it('adds sections with numbered headings', async () => {
    const { editor } = await mountSong(<SectionButtons />);
    await act(async () => {
      editor.update(() => $getSongNodes()[0]?.selectEnd(), { discrete: true });
    });

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Verse' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Bridge' })));

    expect(getSong(editor)?.sections.map((section) => section.label)).toEqual([
      'Verse 1',
      undefined,
      undefined,
      'Verse 2',
      'Bridge',
    ]);
  });

  it('adds a section under the word its button shows', async () => {
    const sections = { verse: 'Vers', chorus: 'Refreng', bridge: 'Bro', tab: 'Tab' };
    const { editor } = await mountSong(<SectionButtons labels={{ sections }} />);
    await act(async () => {
      editor.update(() => $getSongNodes()[0]?.selectEnd(), { discrete: true });
    });

    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Vers' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Refreng' })));

    expect(getSong(editor)?.sections.map((section) => section.label)).toEqual([
      'Verse 1',
      undefined,
      undefined,
      'Vers 2',
      'Refreng 3',
    ]);
    // The words of the buttons are the words of the editor, for its toolbar items too.
    expect(getSectionLabels(editor)).toEqual(sections);
  });

  it('shows the words the editor was given when the labels name none', async () => {
    const { editor } = await mount(
      [
        ...EDITOR,
        configExtension(ChordsExtension, { sectionLabels: { verse: 'Vers', chorus: 'Refreng' } }),
      ],
      <ChordsLabelsContext value={{ newSection: 'Ny del' }}>
        <SectionButtons />
      </ChordsLabelsContext>
    );
    const buttons = () =>
      within(screen.getByRole('group', { name: 'Ny del' }))
        .getAllByRole('button')
        .map((button) => button.textContent);
    expect(buttons()).toEqual(['+ Vers', '+ Refreng', '+ Bridge']);
    expect(getSectionLabels(editor).verse).toBe('Vers');

    // Changed on the editor at run time, the buttons follow.
    await act(async () => setSectionLabels(editor, { bridge: 'Bro' }));
    expect(buttons()).toEqual(['+ Vers', '+ Refreng', '+ Bro']);
  });

  it('follows words set on the editor, also when it was given labels', async () => {
    const sections = { verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', tab: 'Tab' };
    const { editor } = await mountSong(<SectionButtons labels={{ sections }} />);
    await act(async () => setSectionLabels(editor, { verse: 'Vers' }));
    // The button shows the word the heading gets.
    expect(screen.getByRole('button', { name: '+ Vers' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Verse' })).toBeNull();
  });

  it('follows a change of language without a new editor', async () => {
    const norwegian = { verse: 'Vers', chorus: 'Refreng', bridge: 'Bro', tab: 'Tab' };
    const english = { verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', tab: 'Tab' };
    let editor: LexicalEditor | undefined;
    const Capture = () => {
      editor = useLexicalComposerContext()[0];
      return null;
    };
    const extension = defineExtension({ name: '[test]', dependencies: EDITOR });
    const page = (sections: typeof english) => (
      <ChordsLabelsContext value={{ sections }}>
        <LexicalExtensionComposer extension={extension} contentEditable={null}>
          <SectionButtons />
          <ContentEditable />
          <Capture />
        </LexicalExtensionComposer>
      </ChordsLabelsContext>
    );
    const view = render(page(english));
    await act(async () => {});
    const mounted = editor;
    if (!mounted) throw new Error('The editor was not captured');
    await act(async () => setSong(mounted, SONG));
    await act(async () => {
      mounted.update(() => $getSongNodes()[0]?.selectEnd(), { discrete: true });
    });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Bridge' })));

    view.rerender(page(norwegian));
    await act(async () => {});
    await act(async () => fireEvent.click(screen.getByRole('button', { name: '+ Bro' })));

    expect(editor).toBe(mounted);
    expect(getSong(mounted)?.sections.map((section) => section.label)).toEqual([
      'Verse 1',
      undefined,
      undefined,
      'Bridge',
      'Bro 2',
    ]);
  });

  it('changes the view of its editor and never the document', async () => {
    const { editor, container } = await mountSong(<ChordsViewControls />);
    const before = stored(editor);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Transpose up' })));
    await act(async () => fireEvent.click(screen.getByRole('radio', { name: 'B / Bb' })));
    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: 'Capo' }), { target: { value: '3' } });
    });

    expect(screen.getByRole('status', { name: 'Transposed' }).textContent).toBe('+1');
    // Up one and capo three: two semitones down from G is F.
    expect(chips(container)[0]).toBe('F');
    expect(stored(editor)).toBe(before);
  });

  it('gives the song of the editor to a reader beside it', async () => {
    const Beside = () => {
      const song = useSong();
      return song ? <SongReader song={song} /> : null;
    };
    const { editor } = await mount(EDITOR, <Beside />);
    await act(async () => setSong(editor, SONG));

    expect(screen.getByRole('heading', { level: 2, name: 'Tide table' })).toBeTruthy();
  });
});

describe('the view controls', () => {
  it('are controlled, and tell every change', () => {
    const onChange = vi.fn();
    render(
      <ViewControls
        view={{ transpose: -1, capo: 0, notation: 'mixed' }}
        onChange={onChange}
        maxCapo={3}
      />
    );

    expect(screen.getByRole('status', { name: 'Transposed' }).textContent).toBe('−1');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'None',
      'Capo 1',
      'Capo 2',
      'Capo 3',
    ]);
    expect(screen.getByRole('radio', { name: 'H / Bb' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Transpose down' }));
    fireEvent.click(screen.getByRole('radio', { name: 'H / B' }));
    expect(onChange.mock.calls).toEqual([
      [{ transpose: -2, capo: 0, notation: 'mixed' }],
      [{ transpose: -1, capo: 0, notation: 'nordic' }],
    ]);
  });

  it('can leave out the capo and the notation, and speak another language', () => {
    render(
      <ViewControls
        view={{ transpose: 0, capo: 0, notation: 'mixed' }}
        onChange={() => {}}
        capo={false}
        notations={[]}
        labels={{ transpose: 'Transponer', transposeUp: 'Transponer opp' }}
      />
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByRole('group', { name: 'Transponer' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Transponer opp' })).toBeTruthy();
  });
});

describe('the song reader', () => {
  const chords = (container: HTMLElement) =>
    [...container.querySelectorAll('.scribo-chords-reader-chord')]
      .map((chord) => chord.textContent)
      .filter(Boolean);

  it('draws a song from the model, without an editor', () => {
    const { container } = render(<SongReader song={SONG} />);

    expect(screen.getByRole('article', { name: 'Tide table' })).toBeTruthy();
    expect(container.querySelector('.scribo-chords-reader-facts')?.textContent).toBe(
      'The Test Band · Key G · 90 BPM'
    );
    expect(
      [...container.querySelectorAll('.scribo-chords-reader-label')].map((l) => l.textContent)
    ).toEqual(['Verse 1', 'Chorus', 'Chorus']);
    expect(chords(container)).toEqual(['G', 'D', 'Em', 'C', 'H7', 'G', 'C']);
    expect(container.querySelector('.scribo-chords-reader-annotation')?.textContent).toBe('Softly');
    expect(container.querySelector('.scribo-chords-reader-repeat')?.textContent).toBe(
      'The chorus is repeated'
    );
    // No editor is on the page.
    expect(container.querySelector('[contenteditable]')).toBeNull();
  });

  it("shows the title it is given in place of the song's own", () => {
    const { container, rerender } = render(<SongReader song={SONG} title="Envelope title" />);
    expect(screen.getByRole('article', { name: 'Envelope title' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Envelope title');

    // An empty title is a title too: none is shown.
    rerender(<SongReader song={SONG} title="" />);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(container.querySelector('.scribo-chords-reader')?.hasAttribute('aria-label')).toBe(
      false
    );
  });

  it('still shows a subtitle that is the only thing under an empty title', () => {
    const song = { ...SONG, meta: { subtitle: 'A work song' } };
    const { container } = render(<SongReader song={song} title="" />);
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(container.querySelector('.scribo-chords-reader-subtitle')?.textContent).toBe(
      'A work song'
    );
  });

  it('keeps a chord in the middle of a word inside that word', () => {
    const { container } = render(<SongReader song={SONG} header={false} />);
    const word = [...container.querySelectorAll('.scribo-chords-reader-word')].find(
      (element) => element.textContent === 'HarCbour'
    );
    expect(word?.querySelectorAll('.scribo-chords-reader-unit').length).toBe(2);
    expect(container.querySelector('.scribo-chords-reader-head')).toBeNull();
    // A line without chords has no row for them.
    const plain = [...container.querySelectorAll('.scribo-chords-reader-line')].find(
      (line) => line.textContent === 'No chords on this line'
    );
    expect(plain?.hasAttribute('data-chords')).toBe(false);
  });

  it('shows the song under view settings and does not change it', () => {
    const before = JSON.stringify(SONG);
    const { container } = render(
      <SongReader song={SONG} view={{ transpose: 0, capo: 2, notation: 'english' }} />
    );

    expect(chords(container)).toEqual(['F', 'C', 'Dm', 'Bb', 'A7', 'F', 'Bb']);
    expect(container.querySelector('.scribo-chords-reader-facts')?.textContent).toBe(
      'The Test Band · Key F · Capo 2 · 90 BPM'
    );
    expect(JSON.stringify(SONG)).toBe(before);
  });

  it('groups the pieces of a line by word', () => {
    expect(
      wordGroups([
        { chord: 'G', text: 'Boats come ' },
        { chord: 'D', text: 'in' },
      ])
    ).toEqual([
      [{ chord: 'G', text: 'Boats ' }],
      [{ text: 'come ' }],
      [{ chord: 'D', text: 'in' }],
    ]);
    expect(wordGroups([{ text: 'Har' }, { chord: 'C', text: 'bour' }])).toEqual([
      [{ text: 'Har' }, { chord: 'C', text: 'bour' }],
    ]);
    expect(wordGroups([{ chord: 'G', text: '' }])).toEqual([[{ chord: 'G', text: '' }]]);
  });

  it('draws a tab as it is written', () => {
    const tab = parseChordPro('{start_of_tab}\ne|--0--[2]--|\n{end_of_tab}');
    const { container } = render(<SongReader song={tab} />);
    expect(container.querySelector('.scribo-chords-reader-tab')?.textContent).toBe('e|--0--[2]--|');
  });
});

describe('play mode', () => {
  it('draws the song, starts and stops, and leaves on Escape', () => {
    const onClose = vi.fn();
    const { container } = render(<PlayMode song={SONG} onClose={onClose} />);
    const play = container.querySelector('.scribo-chords-play') as HTMLElement;

    expect(screen.getByRole('heading', { level: 2, name: 'Tide table' })).toBeTruthy();
    expect(play.hasAttribute('data-playing')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(play.hasAttribute('data-playing')).toBe(true);
    fireEvent.keyDown(window, { code: 'Space' });
    expect(play.hasAttribute('data-playing')).toBe(false);
    fireEvent.click(screen.getByRole('region'));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows the title it is given in place of the song's own", () => {
    render(<PlayMode song={SONG} title="Envelope title" onClose={() => {}} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Envelope title' })).toBeTruthy();
    expect(screen.getByRole('article', { name: 'Envelope title' })).toBeTruthy();
  });

  it('keeps its own view when it is not controlled', () => {
    const { container } = render(<PlayMode song={SONG} onClose={() => {}} />);
    const first = () => container.querySelector('.scribo-chords-reader-chord')?.textContent;

    expect(screen.getByRole('status', { name: 'Transposed' }).textContent).toBe('G');
    fireEvent.click(screen.getByRole('button', { name: 'Transpose up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Transpose up' }));
    expect(first()).toBe('A');
    expect(screen.getByRole('status', { name: 'Transposed' }).textContent).toBe('+2');
  });

  it('tells a controlling parent of a transposition', () => {
    const onViewChange = vi.fn();
    render(
      <PlayMode
        song={SONG}
        view={{ transpose: 1, capo: 0, notation: 'english' }}
        onViewChange={onViewChange}
        onClose={() => {}}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Transpose down' }));
    expect(onViewChange).toHaveBeenCalledWith({ transpose: 0, capo: 0, notation: 'english' });
  });

  it('sets speed and text size within their limits', () => {
    const { container } = render(
      <PlayMode song={SONG} onClose={() => {}} initialSpeed={9} initialSize={38} />
    );
    const play = container.querySelector('.scribo-chords-play') as HTMLElement;

    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    fireEvent.click(screen.getByRole('button', { name: 'Faster' }));
    expect(screen.getByText('Speed 10')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Larger text' }));
    fireEvent.click(screen.getByRole('button', { name: 'Larger text' }));
    expect(play.style.getPropertyValue('--scribo-chords-play-size')).toBe('40px');
    // jsdom has no wake lock.
    expect(screen.getByText('The screen may turn off')).toBeTruthy();
    expect(scrollSpeed(3)).toBe(27);
  });
});

describe('the wake lock of play mode', () => {
  /** A stand-in for the browser's wake lock, which hands out sentinels that the browser can release. */
  function fakeWakeLock() {
    const sentinels: Array<{ released: boolean; drop(): void; release(): Promise<void> }> = [];
    const wakeLock = {
      request: vi.fn(async () => {
        const target = new EventTarget();
        const sentinel = Object.assign(target, {
          released: false,
          // What the browser does when the page is hidden.
          drop() {
            sentinel.released = true;
            target.dispatchEvent(new Event('release'));
          },
          async release() {
            sentinel.drop();
          },
        });
        sentinels.push(sentinel);
        return sentinel;
      }),
    };
    Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true });
    return { wakeLock, sentinels };
  }

  function setVisibility(state: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('says the screen stays on only while it holds the lock, and takes it again', async () => {
    const { wakeLock, sentinels } = fakeWakeLock();
    const view = render(<PlayMode song={SONG} onClose={() => {}} />);
    await act(async () => {});
    expect(screen.getByText('The screen stays on')).toBeTruthy();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    // The page is hidden: the browser releases the lock.
    await act(async () => {
      sentinels[0]?.drop();
      setVisibility('hidden');
    });
    expect(screen.getByText('The screen may turn off')).toBeTruthy();
    expect(wakeLock.request).toHaveBeenCalledTimes(1);

    // The page is shown again: play mode asks for the lock again.
    await act(async () => setVisibility('visible'));
    expect(wakeLock.request).toHaveBeenCalledTimes(2);
    expect(screen.getByText('The screen stays on')).toBeTruthy();

    // Leaving play mode gives the lock back and asks for no more.
    view.unmount();
    expect(sentinels[1]?.released).toBe(true);
    setVisibility('hidden');
    setVisibility('visible');
    expect(wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it('says the screen may turn off when the lock is refused', async () => {
    const { wakeLock } = fakeWakeLock();
    wakeLock.request.mockRejectedValue(new Error('NotAllowedError'));
    render(<PlayMode song={SONG} onClose={() => {}} />);
    await act(async () => {});
    expect(screen.getByText('The screen may turn off')).toBeTruthy();
  });
});
