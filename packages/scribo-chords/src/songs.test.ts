// @vitest-environment node
import { BaseExtension } from '@eventuras/scribo-core';
import { parseChordPro } from '@eventuras/scribo-music-core/song';
import { $createParagraphNode, $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $createSongNodeFromSong,
  $getSongNodes,
  $setSong,
  $setSongMeta,
  ChordsExtension,
  getSong,
  setSongMeta,
} from './index.js';
import { buildEditor, read, update } from './testing/editor.js';

const SONG = parseChordPro(
  '{title: Low tide}\n{artist: The Gulls}\n{key: G}\n{tempo: 96}\n{x_note: slow}\n[G]Nets are [D]dry\n'
);

function songEditor() {
  const editor = buildEditor(BaseExtension, ChordsExtension);
  update(editor, () => {
    $setSong(SONG);
  });
  return editor;
}

describe('setSongMeta', () => {
  it('sets the title and leaves the facts', () => {
    const editor = songEditor();
    expect(setSongMeta(editor, { title: 'High tide' })).toBe(true);
    expect(getSong(editor)).toEqual({ ...SONG, title: 'High tide' });
  });

  it('sets the facts it is given and keeps the rest', () => {
    const editor = songEditor();
    setSongMeta(editor, { key: 'Am', capo: 2 });
    expect(getSong(editor)?.title).toBe('Low tide');
    expect(getSong(editor)?.meta).toEqual({
      artist: 'The Gulls',
      key: 'Am',
      tempo: 96,
      capo: 2,
      extra: [['x_note', 'slow']],
    });
  });

  it('removes a fact given as null, and leaves one given as undefined', () => {
    const editor = songEditor();
    setSongMeta(editor, { key: null, tempo: undefined, artist: null });
    expect(getSong(editor)?.meta).toEqual({ tempo: 96, extra: [['x_note', 'slow']] });
  });

  it('sets the title and facts in one step of the history', () => {
    const editor = songEditor();
    let updates = 0;
    const stop = editor.registerUpdateListener(() => updates++);
    setSongMeta(editor, { title: 'High tide', key: 'D', time: '3/4' });
    stop();
    expect(updates).toBe(1);
    expect(getSong(editor)).toMatchObject({ title: 'High tide', meta: { key: 'D', time: '3/4' } });
  });

  it('writes nothing when the patch changes nothing', () => {
    const editor = songEditor();
    const before = editor.getEditorState();
    expect(setSongMeta(editor, { title: 'Low tide', key: 'G', capo: null })).toBe(true);
    expect(editor.getEditorState()).toBe(before);
  });

  it('says so when the document has no song', () => {
    const editor = buildEditor(BaseExtension, ChordsExtension);
    update(editor, () => {
      $getRoot().clear().append($createParagraphNode());
    });
    expect(setSongMeta(editor, { title: 'High tide' })).toBe(false);
    expect(getSong(editor)).toBeNull();
  });

  it('sets the first song of a document with several, or the one it is given', () => {
    const editor = songEditor();
    update(editor, () => {
      $getRoot().append($createSongNodeFromSong({ ...SONG, title: 'Second' }));
    });
    setSongMeta(editor, { title: 'First' });
    update(editor, () => {
      $setSongMeta({ key: 'E' }, $getSongNodes()[1]);
    });
    expect(
      read(editor, () => $getSongNodes().map((node) => [node.getTitle(), node.getMeta().key]))
    ).toEqual([
      ['First', 'G'],
      ['Second', 'E'],
    ]);
  });
});
