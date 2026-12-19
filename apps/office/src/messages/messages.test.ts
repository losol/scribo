import { describe, expect, it } from 'vitest';

import { CATALOGS, DEFAULT_LOCALE, formatWhen, LOCALES } from './index';

/** Every key of a catalog with the kind of its value: `chords.capoFret: function`. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) =>
      shape(child, path ? `${path}.${key}` : key)
    );
  }
  return [`${path}: ${typeof value}`];
}

describe('the message catalogs', () => {
  it('default to Bokmål', () => {
    expect(DEFAULT_LOCALE).toBe('nb');
  });

  it('have the same keys, each a string or a function in both', () => {
    const reference = shape(CATALOGS.nb).sort();
    expect(reference.length).toBeGreaterThan(50);
    for (const locale of LOCALES) {
      expect(shape(CATALOGS[locale]).sort(), locale).toEqual(reference);
    }
  });

  it('leave no text empty', () => {
    for (const locale of LOCALES) {
      const walk = (value: unknown, path: string): void => {
        if (typeof value === 'string') expect(value.trim(), `${locale}.${path}`).not.toBe('');
        else if (typeof value === 'object' && value !== null) {
          for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
        }
      };
      walk(CATALOGS[locale], '');
    }
  });

  it("use the concept's words", () => {
    const { nb, en } = CATALOGS;
    expect([nb.appName, nb.notes, nb.songbook, nb.playMode]).toEqual([
      'Loskontoret',
      'Notater',
      'Sangboka',
      'Spillemodus',
    ]);
    expect([nb.saved, nb.saving, nb.onlyYou]).toEqual(['Lagret', 'Lagrer …', 'Bare du ser dette']);
    expect([en.appName, en.notes, en.songbook, en.playMode]).toEqual([
      'Los Office',
      'Notes',
      'The Songbook',
      'Play mode',
    ]);
    expect([en.saved, en.saving]).toEqual(['Saved', 'Saving …']);
  });

  it('show the clock for today and the date otherwise', () => {
    const now = new Date(2026, 11, 4, 15, 0);
    expect(formatWhen(new Date(2026, 11, 4, 9, 5).toISOString(), 'nb', now)).toMatch(/^09[:.]05$/);
    expect(formatWhen(new Date(2026, 10, 2, 9, 5).toISOString(), 'nb', now)).toContain('2026');
    expect(formatWhen('not a time', 'en', now)).toBe('');
  });
});
