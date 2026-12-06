// @vitest-environment jsdom
import { BaseExtension } from '@eventuras/scribo-core';
import { hasMoreFlats, parseChordPro } from '@eventuras/scribo-music-core/song';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { act, cleanup, render } from '@testing-library/react';
import { $createTextNode, defineExtension, type LexicalEditor } from 'lexical';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongDocumentExtension, setChordsView } from '../extension.js';
import { $isSongLineNode } from '../nodes.js';
import { $getSongNodes, setSong } from '../songs.js';
import { ChordsReactExtension } from './index.js';

// The real song model, with a count of how often a song's chords are scanned
// to choose between flats and sharps.
vi.mock('@eventuras/scribo-music-core/song', async (original) => {
  const actual = await original<typeof import('@eventuras/scribo-music-core/song')>();
  return { ...actual, hasMoreFlats: vi.fn(actual.hasMoreFlats) };
});

afterEach(cleanup);

async function mount() {
  let editor: LexicalEditor | undefined;
  const Capture = () => {
    editor = useLexicalComposerContext()[0];
    return null;
  };
  const extension = defineExtension({
    name: '[test]',
    dependencies: [BaseExtension, SongDocumentExtension, ChordsReactExtension],
  });
  const view = render(
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      <ContentEditable />
      <Capture />
    </LexicalExtensionComposer>
  );
  await act(async () => {});
  if (!editor) throw new Error('The editor was not captured');
  return { editor, container: view.container };
}

const chips = (container: HTMLElement) =>
  [...container.querySelectorAll('.scribo-chords-chip')].map((chip) => chip.textContent);

describe('the spelling of a song without a key', () => {
  // Twelve chords, more flats than sharps, and no key to go by.
  const SONG = parseChordPro(
    ['[Eb]a [Bb]b [Ab]c [Cm]d', '[Eb]e [Bb]f [F#]g [Gm]h', '[Ab]i [Bb]j [Eb]k [Cm]l'].join('\n')
  );

  it('is worked out once for each state of the document, not once for each chord', async () => {
    const { editor, container } = await mount();
    await act(async () => setSong(editor, SONG));
    expect(chips(container)).toHaveLength(12);

    let states = 0;
    editor.registerUpdateListener(() => states++);
    vi.mocked(hasMoreFlats).mockClear();
    await act(async () => {
      editor.update(
        () => {
          const line = $getSongNodes()[0]?.getChildren().find($isSongLineNode);
          line?.append($createTextNode(' more'));
        },
        { discrete: true }
      );
    });
    // Twelve chips asked; the chords were looked at once for each new state.
    const scans = vi.mocked(hasMoreFlats).mock.calls.length;
    expect(states).toBeGreaterThan(0);
    expect(scans).toBeGreaterThan(0);
    expect(scans).toBeLessThanOrEqual(states);
    expect(scans).toBeLessThan(12);

    // A change of view makes no new state: the chords move, and are looked at
    // once more at most, for the new shift.
    await act(async () => setChordsView(editor, { transpose: 1, capo: 0, notation: 'english' }));
    expect(vi.mocked(hasMoreFlats).mock.calls.length).toBeLessThanOrEqual(scans + 1);
    // Flats, as the song has more of them: E flat up one is E, B flat is B, F sharp is G.
    expect(chips(container).slice(0, 2)).toEqual(['E', 'B']);
  });

  it('follows the chords as they change', async () => {
    const { editor, container } = await mount();
    await act(async () => setSong(editor, parseChordPro('[F#]a [C#]b [Bb]c')));
    await act(async () => setChordsView(editor, { transpose: 2, capo: 0, notation: 'english' }));
    // More sharps: sharps.
    expect(chips(container)).toEqual(['G#', 'D#', 'C']);

    await act(async () => setSong(editor, parseChordPro('[F#]a [Eb]b [Bb]c')));
    // More flats now.
    expect(chips(container)).toEqual(['Ab', 'F', 'C']);
  });
});
