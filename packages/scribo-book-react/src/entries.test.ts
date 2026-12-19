// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as reader from './reader/index.js';

const manifest = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '..', 'package.json'), 'utf8')
) as { exports: Record<string, unknown>; dependencies: Record<string, string> };

describe('the entries', () => {
  it('is the reader, and nothing else yet', () => {
    expect(Object.keys(manifest.exports)).toEqual(['./reader']);
    expect(Object.keys(reader).sort()).toEqual([
      'BookCover',
      'BookFlow',
      'BookOutline',
      'BookPage',
      'BookView',
      'DEFAULT_BOOK_LABELS',
      'IMAGE_WIDTHS',
      'bookStops',
      'chapterId',
      'imageSources',
      'stopIndex',
      'stopOfPage',
    ]);
  });

  it('depends on the book core alone: no Lexical, no editor', () => {
    expect(Object.keys(manifest.dependencies)).toEqual(['@eventuras/scribo-book-core']);
  });
});
