import { describe, expect, it } from 'vitest';
import {
  formatChordPro,
  formatLyricLine,
  parseChordPro,
  parseChordsOverLyrics,
  parseLyricLine,
  SAMPLE_CHORDPRO,
} from './index.js';

describe('parseLyricLine', () => {
  it('splits chords and text', () => {
    expect(parseLyricLine('Hei [Am]du [*Rolig]sjø')).toEqual([
      { text: 'Hei ' },
      { chord: 'Am', text: 'du ' },
      { chord: '*Rolig', text: 'sjø' },
    ]);
  });

  it('keeps a [ without ] as text', () => {
    expect(parseLyricLine('a [b c')).toEqual([{ text: 'a [b c' }]);
  });

  it('reads lines of chords alone and empty lines', () => {
    expect(parseLyricLine('[C][G]')).toEqual([
      { chord: 'C', text: '' },
      { chord: 'G', text: '' },
    ]);
    expect(parseLyricLine('')).toEqual([]);
  });

  it('is undone by formatLyricLine', () => {
    for (const line of ['Hei [Am]du [*Rolig]sjø', '[C][G]', 'bare tekst', '']) {
      expect(formatLyricLine(parseLyricLine(line))).toBe(line);
    }
  });
});

describe('parseChordPro', () => {
  it('reads the meta, the long and short forms and the labels', () => {
    const song = parseChordPro(
      [
        '{t: Kaiavisa}',
        '{st: en liten en}',
        '{artist: Kaigjengen}',
        '{key: Am}',
        '{capo: 2}',
        '{tempo: 80}',
        '{time: 3/4}',
        '{meta: artist Ola}',
        '{sov: Vers 1}',
        '[Am]kaffe [G]kopp',
        '{eov}',
        '{soc}',
        '[C]refreng',
        '{eoc}',
        '{start_of_bridge: Bro}',
        '[F]bro',
        '{end_of_bridge}',
        '',
      ].join('\n')
    );

    expect(song.title).toBe('Kaiavisa');
    expect(song.meta).toEqual({
      subtitle: 'en liten en',
      artist: 'Ola',
      key: 'Am',
      capo: 2,
      tempo: 80,
      time: '3/4',
    });
    expect(song.sections.map((section) => [section.kind, section.label])).toEqual([
      ['verse', 'Vers 1'],
      ['chorus', undefined],
      ['bridge', 'Bro'],
    ]);
  });

  it('keeps the lines of a tab as they are', () => {
    const song = parseChordPro('{sot}\ne|--3--[x]--|\n{eot}\n');

    expect(song.sections[0]?.lines).toEqual([[{ text: 'e|--3--[x]--|' }]]);
  });

  it('turns {comment} into an annotation line and {chorus} into an empty chorus', () => {
    const song = parseChordPro('{sov}\n{c: Rolig}\n[C]a\n{eov}\n{chorus}\n');

    expect(song.sections[0]?.lines[0]).toEqual([{ chord: '*Rolig', text: '' }]);
    expect(song.sections[1]).toEqual({ kind: 'chorus', lines: [] });
  });

  it('puts lines outside an environment in one unlabelled section, and drops # lines', () => {
    const song = parseChordPro('# note to self\n[C]en\n[G]to\n\n[D]tre\n');

    expect(song.sections.map((section) => [section.kind, section.lines.length])).toEqual([
      ['other', 4],
    ]);
  });

  it('keeps unknown directives and writes them back at the top', () => {
    const song = parseChordPro('{title: X}\n{define: Am base-fret 1}\n{x_custom: hei}\n[C]a\n');

    expect(song.meta.extra).toEqual([
      ['define', 'Am base-fret 1'],
      ['x_custom', 'hei'],
    ]);
    expect(formatChordPro(song).split('\n').slice(0, 3)).toEqual([
      '{title: X}',
      '{define: Am base-fret 1}',
      '{x_custom: hei}',
    ]);
  });

  it('uses the fallback title for a song that names none', () => {
    expect(parseChordPro('[C]a', { titleFallback: 'Uten navn' }).title).toBe('Uten navn');
    expect(parseChordPro('{title: Kaia}\n[C]a', { titleFallback: 'Uten navn' }).title).toBe('Kaia');
  });
});

describe('formatChordPro', () => {
  it('is stable on the second pass', () => {
    const messy =
      '{t:Kaia}\n{sov: Vers 1}\n[Am]en [G]to\n\n{eov}\n{c: Sakte}\n\n{soc}\n[C]x\n{eoc}\n{chorus}\n[F]løs linje\n';
    const once = formatChordPro(parseChordPro(messy));
    const twice = formatChordPro(parseChordPro(once));

    expect(twice).toBe(once);
    expect(parseChordPro(once)).toEqual(parseChordPro(twice));
  });

  it('round-trips the sample song to the same song', () => {
    const song = parseChordPro(SAMPLE_CHORDPRO);

    expect(song.title).toBe('Ferga går klokka åtte');
    expect(song.sections).toHaveLength(5);
    expect(parseChordPro(formatChordPro(song))).toEqual(song);
    expect(formatChordPro(song)).toBe(SAMPLE_CHORDPRO);
  });
});

describe('parseChordsOverLyrics', () => {
  it('pairs a chord line with the lyric line below it, by column', () => {
    const song = parseChordsOverLyrics('Vers 1\nG      D\nKaffen er klar\nC\n');

    expect(song.sections[0]?.label).toBe('Vers 1');
    expect(song.sections[0]?.lines[0]).toEqual([
      { chord: 'G', text: 'Kaffen ' },
      { chord: 'D', text: 'er klar' },
    ]);
    expect(song.sections[0]?.lines[1]).toEqual([{ chord: 'C', text: '' }]);
  });

  it('keeps the lyric before the first chord', () => {
    const song = parseChordsOverLyrics('     Am\nlitt regn\n');

    expect(song.sections[0]?.lines[0]).toEqual([{ text: 'litt ' }, { chord: 'Am', text: 'regn' }]);
  });

  it('does not take a lyric line for a chord line, and ends a section at a blank line', () => {
    const song = parseChordsOverLyrics('Hello Am\n\nG\nregn\n');

    expect(song.sections).toHaveLength(2);
    expect(song.sections[0]?.lines[0]).toEqual([{ text: 'Hello Am' }]);
  });

  it('reads the labels of choruses and bridges', () => {
    const song = parseChordsOverLyrics('[Refreng]\nC\nregn\n\nBridge:\nF\nsol\n');

    expect(song.sections.map((section) => [section.kind, section.label])).toEqual([
      ['chorus', 'Refreng'],
      ['bridge', 'Bridge'],
    ]);
  });
});

describe('directives named like members of Object', () => {
  it('are unknown directives, not sections', () => {
    const text = [
      '{constructor}',
      '{start_of_constructor: X}',
      '[C]one',
      '{end_of_constructor}',
      '{toString: a}',
      '{start_of_toString}',
      '{__proto__: b}',
      '{hasOwnProperty}',
      '{start_of_verse}',
      '[G]two',
      '{end_of_hasOwnProperty}',
      '[D]three',
      '{end_of_verse}',
    ].join('\n');
    const song = parseChordPro(text);

    expect(song.sections).toEqual([
      { kind: 'other', lines: [[{ chord: 'C', text: 'one' }]] },
      {
        kind: 'verse',
        lines: [[{ chord: 'G', text: 'two' }], [{ chord: 'D', text: 'three' }]],
      },
    ]);
    expect(song.meta.extra).toEqual([
      ['constructor', ''],
      ['start_of_constructor', 'X'],
      ['end_of_constructor', ''],
      ['tostring', 'a'],
      ['start_of_tostring', ''],
      ['__proto__', 'b'],
      ['hasownproperty', ''],
      ['end_of_hasownproperty', ''],
    ]);
    expect(Object.keys(song.meta)).toEqual(['extra']);
  });
});

describe('blank lines between lines outside an environment', () => {
  it('are empty lines of the section, and come back as written', () => {
    const text = '[C]one\n\n\n[G]two\n';
    const song = parseChordPro(text);

    expect(song.sections).toEqual([
      {
        kind: 'other',
        lines: [[{ chord: 'C', text: 'one' }], [], [], [{ chord: 'G', text: 'two' }]],
      },
    ]);
    expect(formatChordPro(song)).toBe(text);
  });

  it('keep one gap as one gap, after a header and before an environment too', () => {
    const text = [
      '{title: X}',
      '',
      '[C]one',
      '',
      '[G]two',
      '',
      '{start_of_verse}',
      '[D]three',
      '{end_of_verse}',
      '',
      '[Em]four',
      '',
    ].join('\n');
    const song = parseChordPro(text);

    expect(song.sections.map((section) => [section.kind, section.lines.length])).toEqual([
      ['other', 3],
      ['verse', 1],
      ['other', 1],
    ]);
    expect(formatChordPro(song)).toBe(text);
  });

  it('do not make lines at the start or the end of the section', () => {
    const song = parseChordPro('\n\n[C]one\n\n\n{start_of_chorus}\n{end_of_chorus}\n\n\n');
    expect(song.sections).toEqual([
      { kind: 'other', lines: [[{ chord: 'C', text: 'one' }]] },
      { kind: 'chorus', lines: [] },
    ]);
  });
});

describe('literal brackets', () => {
  it('in lyrics are escaped on the way out and read back as text', () => {
    const song = {
      title: '',
      meta: {},
      sections: [
        {
          kind: 'verse' as const,
          lines: [
            [{ text: 'Sing [hei] and [Am] here ' }, { chord: 'G', text: 'a [b c] d\\e' }],
            [{ text: 'a [b c' }],
          ],
        },
        { kind: 'other' as const, lines: [[{ text: '[x]' }]] },
      ],
    };
    const text = formatChordPro(song);

    expect(text).toContain('Sing \\[hei\\] and \\[Am\\] here [G]a \\[b c\\] d\\\\e\n');
    expect(parseChordPro(text)).toEqual(song);
    expect(formatChordPro(parseChordPro(text))).toBe(text);
  });

  it('are read with or without the escapes', () => {
    expect(parseLyricLine('a \\[b\\] [C]c \\\\ d\\e')).toEqual([
      { text: 'a [b] ' },
      { chord: 'C', text: 'c \\ d\\e' },
    ]);
    expect(formatLyricLine([{ text: 'a [b] ' }, { chord: 'C', text: 'c' }])).toBe('a \\[b\\] [C]c');
  });

  it('in an annotation are kept inside it', () => {
    const line = [{ chord: '*see [Am]', text: 'now' }];
    expect(formatLyricLine(line)).toBe('[*see \\[Am\\]]now');
    expect(parseLyricLine(formatLyricLine(line))).toEqual(line);
  });

  it('are left alone in a tab, which is kept as written', () => {
    const text = '{start_of_tab}\ne|--[2]--\\--|\n{end_of_tab}\n';
    expect(parseChordPro(text).sections[0]?.lines).toEqual([[{ text: 'e|--[2]--\\--|' }]]);
    expect(formatChordPro(parseChordPro(text))).toBe(text);
  });
});

describe('a comment outside an environment', () => {
  it('is written as a comment directive, brackets and all', () => {
    const text = '[C]one\n{comment: Repeat [Chorus]}\n[G]two\n';
    const song = parseChordPro(text);

    expect(song.sections).toEqual([
      {
        kind: 'other',
        lines: [
          [{ chord: 'C', text: 'one' }],
          [{ chord: '*Repeat [Chorus]', text: '' }],
          [{ chord: 'G', text: 'two' }],
        ],
      },
    ]);
    expect(formatChordPro(song)).toBe(text);
  });
});
