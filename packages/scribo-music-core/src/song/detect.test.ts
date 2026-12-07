import { describe, expect, it } from 'vitest';
import { detectSongFormat, SONG_TEXT_LIMIT } from './detect.js';

const lines = (...text: string[]) => text.join('\n');

describe('detectSongFormat: ChordPro', () => {
  it('reads directives and inline chords as ChordPro', () => {
    const text = lines(
      '{title: The night ferry}',
      '{start_of_chorus}',
      '[G]Ropes on the [C]bollard',
      '{end_of_chorus}'
    );
    expect(detectSongFormat(text)).toBe('chordpro');
  });

  it('reads a section environment without chords as ChordPro', () => {
    expect(
      detectSongFormat(lines('{start_of_verse: Verse 1}', 'Gulls above the harbour', '{eov}'))
    ).toBe('chordpro');
  });

  it('reads a fact and a line with chords as ChordPro', () => {
    expect(detectSongFormat(lines('{key: D}', '[D]Out past the [A]breakwater'))).toBe('chordpro');
  });

  it('reads lines of inline chords without directives as ChordPro', () => {
    expect(
      detectSongFormat(lines('[G]Ropes on the [C]bollard', '[D]Lanterns on the [G]quay'))
    ).toBe('chordpro');
    // One chord to a line, glued to its word.
    expect(detectSongFormat(lines('[Am]Fog on the water', '[E7]horn in the dark'))).toBe(
      'chordpro'
    );
    // Windows line ends.
    expect(detectSongFormat('[G]Ropes on the [C]bollard\r\n[D]Lanterns on the [G]quay\r\n')).toBe(
      'chordpro'
    );
  });

  it('is not fooled by brackets that are no chords', () => {
    expect(
      detectSongFormat(
        lines('The minutes [draft] are attached.', 'See the note [sic] and the list [1].')
      )
    ).toBeNull();
    // Section labels in brackets are no chords.
    expect(detectSongFormat(lines('[Verse 1]', 'Gulls above the harbour', '[Chorus]'))).toBeNull();
  });

  it('is not fooled by a stray chord name in brackets', () => {
    expect(
      detectSongFormat(lines('Pick option [A] for the morning ferry.', 'Or wait for the next one.'))
    ).toBeNull();
    // Lettered choices: one bracket at the start of each line, then a space.
    expect(detectSongFormat(lines('[A] the morning ferry', '[B] the evening ferry'))).toBeNull();
    // Markdown links are no chords.
    expect(
      detectSongFormat(
        lines('See [A](https://a.example) and [B](https://b.example).', 'And [C](x).')
      )
    ).toBeNull();
  });

  it('wants more than one line', () => {
    expect(detectSongFormat('[G]Ropes on the [C]bollard')).toBeNull();
    expect(detectSongFormat('{title: The night ferry}')).toBeNull();
  });

  it('wants a song, not directives alone', () => {
    expect(detectSongFormat(lines('{title: The night ferry}', '{key: G}'))).toBeNull();
    expect(detectSongFormat(lines('{start_of_chorus}', '{end_of_chorus}'))).toBeNull();
    // A fact and plain text is no song either: it could be a template.
    expect(detectSongFormat(lines('{title: Minutes}', 'We met at the harbour office.'))).toBeNull();
  });

  it('does not take braces that are no directives for ChordPro', () => {
    expect(detectSongFormat(lines('{name}', 'Hello {name}, [G] is the gate.'))).toBeNull();
    expect(detectSongFormat(lines('{', '  "key": "G"', '}'))).toBeNull();
  });
});

describe('detectSongFormat: chords over lyrics', () => {
  it('reads lines of chords above lines of words', () => {
    const text = lines(
      'G         C',
      'Ropes on the bollard',
      'D              G',
      'Lanterns on the quay'
    );
    expect(detectSongFormat(text)).toBe('chords-over-lyrics');
  });

  it('reads one pair when its chord line has two chords', () => {
    expect(detectSongFormat(lines('Am      E7', 'Fog on the water'))).toBe('chords-over-lyrics');
  });

  it('reads section labels with a pair of one chord', () => {
    expect(detectSongFormat(lines('[Verse 1]', 'G', 'Gulls above the harbour'))).toBe(
      'chords-over-lyrics'
    );
    expect(detectSongFormat(lines('Chorus:', 'D', 'Out past the breakwater'))).toBe(
      'chords-over-lyrics'
    );
    expect(detectSongFormat(lines('Refreng', 'C', 'Ferja går i kveld'))).toBe('chords-over-lyrics');
  });

  it('is not fooled by a single word that is a chord name', () => {
    expect(detectSongFormat('A')).toBeNull();
    expect(detectSongFormat('A\n')).toBeNull();
    expect(detectSongFormat(lines('A', 'is for anchor'))).toBeNull();
  });

  it('is not fooled by an outline with letters', () => {
    expect(
      detectSongFormat(lines('A', 'The morning ferry', 'B', 'The evening ferry', 'C', 'The last'))
    ).toBeNull();
  });

  it('wants a line of words under the chords', () => {
    expect(detectSongFormat(lines('G C D', 'G C D'))).toBeNull();
    expect(detectSongFormat(lines('G C D', '', 'Gulls above the harbour'))).toBeNull();
  });
});

describe('detectSongFormat: other text', () => {
  it('is null for prose, empty text and blank lines', () => {
    expect(detectSongFormat('')).toBeNull();
    expect(detectSongFormat('\n\n  \n')).toBeNull();
    expect(
      detectSongFormat(
        lines(
          'The ferry leaves at seven.',
          'Bring a coat: the wind on the fjord is cold.',
          '',
          'A ticket costs less on board.'
        )
      )
    ).toBeNull();
  });

  it('is null for text longer than a song, whatever it holds', () => {
    const verse = lines('[G]Ropes on the [C]bollard', '[D]Lanterns on the [G]quay', '');
    const long = verse.repeat(Math.ceil(SONG_TEXT_LIMIT / verse.length) + 1);
    expect(long.length).toBeGreaterThan(SONG_TEXT_LIMIT);
    expect(detectSongFormat(long)).toBeNull();
    expect(detectSongFormat(long.slice(0, SONG_TEXT_LIMIT - 100))).toBe('chordpro');
  });

  it('stays quick on a long line that could make a regular expression backtrack', () => {
    const line = `{a${' '.repeat(40_000)}x`;
    const start = performance.now();
    expect(detectSongFormat(lines(line, line))).toBeNull();
    expect(performance.now() - start).toBeLessThan(200);
  });
});
