import { describe, expect, it } from 'vitest';

import { documentTitle, MAX_TITLE } from './title';

describe('documentTitle', () => {
  it('makes one line with single spaces, trimmed', () => {
    expect(documentTitle('  Til  kaia\n')).toBe('Til kaia');
    expect(documentTitle('A\t B\r\nC')).toBe('A B C');
    expect(documentTitle('null\u0000tegn')).toBe('null tegn');
    expect(documentTitle(' \n ')).toBe('');
  });

  it('drops half a surrogate pair and keeps a whole one', () => {
    expect(documentTitle('a\ud83db\udc00c 🎵')).toBe('abc 🎵');
  });

  it('cuts by characters, not by code units, and leaves no space at the cut', () => {
    expect([...documentTitle('🎵'.repeat(MAX_TITLE + 5))].length).toBe(MAX_TITLE);
    expect(documentTitle(`${'x'.repeat(MAX_TITLE - 1)} y`)).toBe('x'.repeat(MAX_TITLE - 1));
  });

  it('changes nothing the second time', () => {
    for (const title of ['  A  B ', 'x'.repeat(300), 'a b']) {
      expect(documentTitle(documentTitle(title))).toBe(documentTitle(title));
    }
  });
});
