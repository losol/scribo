import { describe, expect, it } from 'vitest';
import {
  chordProBlocks,
  formatChordPro,
  formatSongMarkdown,
  formatSongText,
  parseChordPro,
  parseChordsOverLyrics,
  SAMPLE_CHORDPRO,
  viewSong,
} from './index.js';

const SONG = parseChordPro(
  [
    '{title: Kaiavisa}',
    '{artist: Kaigjengen}',
    '{start_of_verse: Vers 1}',
    '[G]Kaffen [D]er klar',
    'ei linje uten akkorder',
    '[C][G]',
    '{end_of_verse}',
    '{start_of_bridge}',
    '{comment: Rolig}',
    'Lang[Am]somt [*sakte]no',
    '{end_of_bridge}',
    '',
  ].join('\n')
);

describe('formatSongText', () => {
  it('writes the chords over the lyrics, by column', () => {
    expect(formatSongText(SONG)).toBe(
      [
        'Kaiavisa',
        'Kaigjengen',
        '',
        'Vers 1',
        'G      D',
        'Kaffen er klar',
        'ei linje uten akkorder',
        'C G',
        '',
        '(Rolig)',
        '    Am   (sakte)',
        'Langsomt no',
        '',
      ].join('\n')
    );
  });

  it('writes the lyrics alone when asked', () => {
    expect(formatSongText(SONG, { chords: false })).toBe(
      [
        'Kaiavisa',
        'Kaigjengen',
        '',
        'Vers 1',
        'Kaffen er klar',
        'ei linje uten akkorder',
        '',
        '',
        '(Rolig)',
        'Langsomt no',
        '',
      ].join('\n')
    );
  });

  it('is read back by parseChordsOverLyrics', () => {
    const song = parseChordPro('{start_of_verse: Vers 1}\n[G]Kaffen [D]er klar\n{end_of_verse}\n');
    const again = parseChordsOverLyrics(formatSongText(song));

    expect(again.sections).toEqual(song.sections);
  });

  it('writes the view of a song when given one', () => {
    const shown = viewSong(parseChordPro('{key: G}\n[G]regn [D]no\n'), {
      transpose: 2,
      capo: 0,
      notation: 'mixed',
    });

    expect(formatSongText(shown)).toBe('A    E\nregn no\n');
  });
});

describe('a song in Markdown', () => {
  it('is a fenced chordpro block', () => {
    const song = parseChordPro(SAMPLE_CHORDPRO);
    const markdown = formatSongMarkdown(song);

    expect(markdown.startsWith('```chordpro\n{title: Ferga går klokka åtte}\n')).toBe(true);
    expect(markdown.endsWith('\n{chorus}\n```')).toBe(true);
    expect(chordProBlocks(markdown).map((block) => parseChordPro(block))).toEqual([song]);
  });

  it('gets a longer fence when the song has backticks', () => {
    const song = parseChordPro('{sot}\n``` e|--3--|\n{eot}\n');
    const markdown = formatSongMarkdown(song);

    expect(markdown.startsWith('````chordpro\n')).toBe(true);
    expect(chordProBlocks(markdown)).toEqual([formatChordPro(song).trimEnd()]);
  });

  it('finds every song in a Markdown text and leaves other code alone', () => {
    const markdown = [
      '# Øving',
      '```chordpro',
      '[C]en',
      '```',
      '```js',
      'const a = 1;',
      '```',
      '```chordpro',
      '[G]to',
    ].join('\n');

    expect(chordProBlocks(markdown)).toEqual(['[C]en', '[G]to']);
  });
});

describe('chords that touch', () => {
  it('are kept apart on the chord line', () => {
    const song = parseChordPro('[C]a[G]b\n[Am]x[Dm7]y[E]z\n[C][G]end\n');
    const text = formatSongText(song);

    expect(text).toBe('C G\na b\nAm Dm7 E\nx  y   z\nC G\n  end\n');
    // The chord lines read back as chord lines.
    const again = parseChordsOverLyrics(text);
    expect(again.sections[0]?.lines.map((line) => line.map((segment) => segment.chord))).toEqual([
      ['C', 'G'],
      ['Am', 'Dm7', 'E'],
      ['C', 'G'],
    ]);
  });
});

describe('chordpro blocks inside other fences', () => {
  it('are examples, not songs', () => {
    const markdown = [
      '````md',
      '```chordpro',
      '[C]example',
      '```',
      '````',
      '~~~text',
      '```chordpro',
      '[D]also an example',
      '```',
      '~~~',
      '```',
      '```chordpro',
      '[E]inside a plain fence',
      '```',
      '```chordpro',
      '[G]a song',
      '```',
      '````chordpro',
      '```chordpro',
      '[A]a song holding a fence',
      '```',
      '````',
    ].join('\n');

    expect(chordProBlocks(markdown)).toEqual([
      '[G]a song',
      '```chordpro\n[A]a song holding a fence\n```',
    ]);
  });

  it('are not closed by a fence of the other character or with text after it', () => {
    const markdown = ['```chordpro', '[C]one', '~~~', '``` not the end', '[G]two', '```'].join(
      '\n'
    );
    expect(chordProBlocks(markdown)).toEqual(['[C]one\n~~~\n``` not the end\n[G]two']);
  });
});
