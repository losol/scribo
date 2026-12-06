// @vitest-environment node

import { parseChordPro } from '@eventuras/scribo-music-core/song';
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import { songOf, songOfSerializedNode, songsOf, stateOfSong } from './serialized.js';

/** A stored body as an app reads it back: any JSON at all. */
const state = (value: unknown) => value as SerializedEditorState;
const node = (value: unknown) => value as SerializedLexicalNode;

describe('reading a stored tree that is damaged', () => {
  it('finds no song in a tree it cannot read', () => {
    for (const body of [
      null,
      undefined,
      'text',
      42,
      [],
      {},
      { root: null },
      { root: 'root' },
      { root: { children: null } },
      { root: { children: 'lines' } },
      { root: { children: [null] } },
      { root: { children: [null, 7, 'x', [], { type: 'paragraph', children: [null] }] } },
    ]) {
      expect(songOf(state(body))).toBeNull();
      expect(songsOf(state(body))).toEqual([]);
    }
  });

  it('reads the songs beside a damaged block', () => {
    const song = parseChordPro('{title: Harbour lights}\n[G]Row the [D]boat\n');
    const good = stateOfSong(song).root.children[0];
    const body = state({ root: { children: [null, { type: 'quote', children: [7, good] }] } });
    expect(songOf(body)).toEqual(song);
  });

  it('reads what it can of a damaged song', () => {
    const song = songOfSerializedNode(
      node({
        type: 'song',
        title: 12,
        meta: 'none',
        children: [
          null,
          'x',
          { type: 'song-section', kind: 'solo', children: [null, { type: 'text', text: 'Solo' }] },
          { type: 'song-line', children: [null, { type: 'chord' }, { type: 'text', text: 5 }, 3] },
          { type: 'song-line', children: 'none' },
          { type: 'song-line' },
        ],
      })
    );
    expect(song).toEqual({
      title: '',
      meta: {},
      sections: [{ kind: 'other', label: 'Solo', lines: [[{ chord: '', text: '5' }], [], []] }],
    });
  });

  it('keeps only the facts of a song that have the right type', () => {
    const song = songOfSerializedNode(
      node({
        type: 'song',
        title: 'Harbour lights',
        meta: {
          artist: 'The Gulls',
          subtitle: 4,
          key: ['G'],
          capo: '2',
          tempo: 96,
          time: null,
          extra: [['x_note', 'slow'], ['bad'], 'no', ['a', 1]],
          unknown: true,
        },
        children: [],
      })
    );
    expect(song.meta).toEqual({ artist: 'The Gulls', tempo: 96, extra: [['x_note', 'slow']] });
  });

  it('reads only plain values as text and chords', () => {
    const hostile = { toString: null };
    const song = songOfSerializedNode(
      node({
        type: 'song',
        children: [
          { type: 'song-section', kind: 'verse', children: [{ type: 'text', text: hostile }] },
          {
            type: 'song-line',
            children: [
              { type: 'chord', symbol: hostile },
              { type: 'text', text: hostile },
              { type: 'text', text: ['a'] },
              { type: 'chord', symbol: ['G'] },
              { type: 'text', text: 7 },
              { type: 'text', text: true },
              { type: 'song-line', children: [{ type: 'chord', symbol: hostile }] },
            ],
          },
        ],
      })
    );
    expect(song.sections).toEqual([
      {
        kind: 'verse',
        lines: [
          [
            { chord: '', text: '' },
            { chord: '', text: '7true[]' },
          ],
        ],
      },
    ]);
    expect(songOf(state({ root: { children: [{ type: 'song', title: hostile }] } }))).toEqual({
      title: '',
      meta: {},
      sections: [],
    });
  });

  it('gives no song for a node that is none', () => {
    expect(songOfSerializedNode(node(null))).toEqual({ title: '', meta: {}, sections: [] });
  });
});
