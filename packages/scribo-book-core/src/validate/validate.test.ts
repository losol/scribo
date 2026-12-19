// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createBook } from '../book/create.js';
import { applyOps } from '../book/ops.js';
import type { Book } from '../book/types.js';
import { printer, sampleBook } from '../testing/sample.js';
import { validateBook } from './validate.js';

const codes = (book: Book, options = {}) => validateBook(book, options).map((issue) => issue.code);

describe('validateBook', () => {
  it('finds little in a book made with care', () => {
    const issues = validateBook(sampleBook(), {
      printer: { ...printer, spineWidth: () => 12 },
      for: 'print',
    });
    expect(issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    // The sea is on the cover and on a spread; the title page's second text is empty;
    // and the title has a bold word, which a page sets plain.
    expect(issues.map((issue) => issue.code).sort()).toEqual([
      'empty-slot',
      'marks-not-set',
      'repeated-photo',
    ]);
  });

  it('puts errors first', () => {
    const book = applyOps(sampleBook(), [
      { op: 'addAsset', asset: { id: 'tiny', width: 400, height: 300, alt: 'Small' } },
    ]);
    const withTiny = applyOps(book, [
      { op: 'placePhoto', at: { spread: 's1', side: 'left', slot: 'photo' }, asset: 'tiny' },
    ]);
    const issues = validateBook(withTiny);
    expect(issues[0]).toMatchObject({
      severity: 'error',
      code: 'low-resolution',
      at: { spread: 's1', side: 'left', slot: 'photo' },
    });
    expect(issues[0]?.data?.wanted).toBe(300);
  });

  it('warns of a photo that is a little short of pixels, once for a photo across a spread', () => {
    const book = applyOps(sampleBook(), [
      { op: 'addAsset', asset: { id: 'mid', width: 3600, height: 1800, alt: 'Middling' } },
      {
        op: 'placePhoto',
        at: { spread: 's2', slot: 'photo' },
        asset: 'mid',
        focus: { x: 0.1, y: 0.5 },
      },
    ]);
    const low = validateBook(book).filter((issue) => issue.code === 'low-resolution');
    expect(low).toHaveLength(1);
    expect(low[0]).toMatchObject({ severity: 'warning', at: { spread: 's2', slot: 'photo' } });
  });

  it('says when a photo across a spread has its focus in the fold, and not when it is clear of it', () => {
    // Nobody has said where the photo's subject is: its middle is no finding.
    expect(codes(sampleBook())).not.toContain('focus-in-gutter');
    const centred = applyOps(sampleBook(), [
      {
        op: 'placePhoto',
        at: { spread: 's2', slot: 'photo' },
        asset: 'sea',
        focus: { x: 0.5, y: 0.4 },
      },
    ]);
    expect(codes(centred)).toContain('focus-in-gutter');
    const moved = applyOps(centred, [
      {
        op: 'placePhoto',
        at: { spread: 's2', slot: 'photo' },
        asset: 'sea',
        focus: { x: 0.25, y: 0.5 },
      },
    ]);
    expect(codes(moved)).not.toContain('focus-in-gutter');
  });

  it('checks the cover: the spine for text, the focus against the spine', () => {
    const book = sampleBook();
    expect(codes(book, { printer })).toContain('spine-too-thin');
    expect(codes(book, { printer: { ...printer, spineWidth: () => 12 } })).not.toContain(
      'spine-too-thin'
    );
    // The cover photo's focus is well onto the front.
    expect(codes(book, { printer })).not.toContain('focus-on-spine');
    const centred = applyOps(book, [
      {
        op: 'placePhoto',
        at: { cover: 'sheet', slot: 'photo' },
        asset: 'sea',
        focus: { x: 0.5, y: 0.5 },
      },
    ]);
    expect(codes(centred, { printer })).toContain('focus-on-spine');
  });

  it('asks for a printer before a print', () => {
    expect(codes(sampleBook(), { for: 'print' })).toContain('spine-unknown');
    expect(codes(sampleBook())).not.toContain('spine-unknown');
  });

  it('counts the pages against the printer', () => {
    const data = (pages: Partial<typeof printer.pages>) =>
      validateBook(sampleBook(), {
        printer: { ...printer, pages: { ...printer.pages, ...pages } },
      }).find((issue) => issue.code === 'page-count')?.data;
    expect(data({})).toBeUndefined();
    expect(data({ min: 20 })).toEqual({ pages: 8, min: 20 });
    expect(data({ max: 6 })).toEqual({ pages: 8, max: 6 });
    expect(data({ multipleOf: 6 })).toEqual({ pages: 8, multipleOf: 6 });
  });

  it('checks a book that did not come through the operations', () => {
    const broken: Book = {
      ...createBook({ title: 'Broken' }),
      opening: { template: 'nope', slots: {} },
      closing: { template: 'spread-full', slots: {} },
      spreads: [
        {
          id: 'a',
          kind: 'pages',
          left: {
            template: 'photo',
            slots: {
              photo: { kind: 'photo', asset: 'gone' },
              extra: { kind: 'text', markdown: 'x' },
            },
          },
          right: { template: 'photo', slots: { photo: { kind: 'text', markdown: 'x' } } },
        },
      ],
    };
    const issues = validateBook(broken);
    expect(
      issues
        .filter((issue) => issue.severity === 'error')
        .map((issue) => issue.code)
        .sort()
    ).toEqual(['missing-asset', 'unknown-slot', 'unknown-template', 'wrong-kind', 'wrong-scope']);
  });

  it('notes photos nobody has described, used twice, or not used', () => {
    const book = applyOps(sampleBook(), [
      { op: 'updateAsset', asset: 'boat', changes: { alt: undefined } },
      { op: 'updateAsset', asset: 'ida', changes: { alt: '' } },
      { op: 'addAsset', asset: { id: 'spare', width: 3000, height: 2000 } },
    ]);
    const notes = validateBook(book).filter(
      (issue) => issue.severity === 'info' && issue.data?.asset
    );
    expect(notes.map((issue) => [issue.code, issue.data?.asset])).toEqual([
      ['repeated-photo', 'sea'],
      ['missing-alt', 'boat'],
      ['unused-asset', 'spare'],
    ]);
  });

  it('warns of a caption with no photo and of an empty photo slot', () => {
    const book = applyOps(sampleBook(), [
      { op: 'clearSlot', at: { spread: 's1', side: 'left', slot: 'photo' } },
    ]);
    const found = validateBook(book).filter(
      (issue) => 'at' in issue && issue.at && 'spread' in issue.at && issue.at.spread === 's1'
    );
    expect(found.map((issue) => [issue.severity, issue.code])).toEqual([
      ['warning', 'empty-slot'],
      ['warning', 'caption-without-photo'],
    ]);
  });

  it('says when a text does not fit its slot, and where', () => {
    const long = 'A caption that goes on and on. '.repeat(40);
    const book = applyOps(sampleBook(), [
      { op: 'setText', at: { spread: 's1', side: 'left', slot: 'caption' }, markdown: long },
    ]);
    const issue = validateBook(book).find((one) => one.code === 'text-overflow');
    expect(issue).toEqual({
      severity: 'error',
      code: 'text-overflow',
      at: { spread: 's1', side: 'left', slot: 'caption' },
      data: { size: 9 },
    });
    expect(codes(sampleBook())).not.toContain('text-overflow');
  });

  it('warns of a face it cannot measure, unless the host gives one', () => {
    const book = applyOps(sampleBook(), [
      { op: 'setTheme', theme: { fonts: { display: 'Playfair Display', body: 'Source Sans 3' } } },
    ]);
    expect(validateBook(book).filter((one) => one.code === 'unmeasured-face')).toEqual([
      { severity: 'warning', code: 'unmeasured-face', data: { family: 'Playfair Display' } },
    ]);
    const typefaces = {
      'Playfair Display': { ascent: 1.08, descent: 0.25, measure: (text: string) => text.length },
    };
    expect(codes(book, { typefaces })).not.toContain('unmeasured-face');
    expect(codes(sampleBook())).not.toContain('unmeasured-face');
  });

  it('notes a text with marks, which a page sets plain', () => {
    const issues = validateBook(sampleBook()).filter((one) => one.code === 'marks-not-set');
    expect(issues).toEqual([
      { severity: 'info', code: 'marks-not-set', at: { page: 'opening', slot: 'title' } },
    ]);
  });
});
