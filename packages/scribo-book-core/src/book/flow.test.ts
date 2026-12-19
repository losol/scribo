// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sampleBook } from '../testing/sample.js';
import { flowBook, outlineBook } from './flow.js';
import { applyOps } from './ops.js';
import { hasMarks, oneLine, plainText } from './text.js';

describe('flowBook', () => {
  it('gives the book in reading order, with a chapter from a title', () => {
    expect(flowBook(sampleBook())).toEqual([
      // The front cover's picture; its texts repeat the title and are left out.
      { kind: 'figure', photos: [{ asset: 'sea', alt: 'The sea at dusk' }] },
      {
        kind: 'chapter',
        id: '@opening',
        at: { page: 'opening' },
        title: 'By the sea',
        children: [
          { kind: 'page-break', page: 1 },
          {
            kind: 'figure',
            photos: [{ asset: 'boat', alt: 'A boat at the quay' }],
            caption: 'The quay, July',
          },
          { kind: 'page-break', page: 2 },
          { kind: 'figure', photos: [{ asset: 'ida', alt: 'Ida on the pier' }] },
          { kind: 'figure', photos: [{ asset: 'ole', alt: 'Ole with a fish' }] },
          { kind: 'page-break', page: 3 },
          { kind: 'figure', photos: [{ asset: 'sea', alt: 'The sea at dusk' }] },
          { kind: 'page-break', page: 5 },
          { kind: 'heading', markdown: 'Home again' },
          { kind: 'paragraph', markdown: 'It rained.\n\nWe did not mind.' },
        ],
      },
    ]);
  });

  it('leaves the page breaks out when asked', () => {
    const kinds = JSON.stringify(flowBook(sampleBook(), { pageBreaks: false }));
    expect(kinds).not.toContain('page-break');
  });

  it('makes one figure of the photos a caption names', () => {
    const templates = [
      {
        id: 'pair',
        scope: 'page' as const,
        slots: [
          { name: 'a', kind: 'photo' as const, box: { x: 0, y: 0, width: 0.5, height: 0.8 } },
          { name: 'b', kind: 'photo' as const, box: { x: 0.5, y: 0, width: 0.5, height: 0.8 } },
          {
            name: 'caption',
            kind: 'text' as const,
            role: 'caption' as const,
            captionOf: ['a', 'b'],
            box: { x: 0, y: 0.85, width: 1, height: 0.15 },
          },
        ],
      },
    ];
    const book = applyOps(
      sampleBook(),
      [
        { op: 'setTemplate', at: { page: 'closing' }, template: 'pair' },
        { op: 'placePhoto', at: { page: 'closing', slot: 'b' }, asset: 'ole' },
        { op: 'placePhoto', at: { page: 'closing', slot: 'a' }, asset: 'ida' },
        { op: 'setText', at: { page: 'closing', slot: 'caption' }, markdown: 'Ida and Ole' },
      ],
      { templates }
    );
    const flow = flowBook(book, { templates, pageBreaks: false });
    const chapter = flow.find((node) => node.kind === 'chapter');
    expect(chapter?.kind === 'chapter' && chapter.children.at(-1)).toEqual({
      kind: 'figure',
      photos: [
        { asset: 'ida', alt: 'Ida on the pier' },
        { asset: 'ole', alt: 'Ole with a fish' },
      ],
      caption: 'Ida and Ole',
    });
  });

  it('lists the chapters with the page each opens on', () => {
    const book = applyOps(sampleBook(), [
      { op: 'setTemplate', at: { spread: 's3', side: 'right' }, template: 'title' },
      { op: 'setText', at: { spread: 's3', side: 'right', slot: 'title' }, markdown: 'Autumn' },
    ]);
    expect(outlineBook(book)).toEqual([
      { title: 'By the sea', at: { page: 'opening' }, page: 1 },
      { title: 'Autumn', at: { spread: 's3', side: 'right' }, page: 7 },
    ]);
  });
});

describe('plainText', () => {
  it('takes the marks out and keeps the words and the line breaks', () => {
    expect(plainText('By the **sea**, _again_')).toBe('By the sea, again');
    expect(plainText('A [link](https://example.com) and `code`')).toBe('A link and code');
    expect(plainText('One\n\nTwo  \nThree')).toBe('One\n\nTwo\nThree');
    expect(plainText('5 * 3 * 2 and snake_case_name')).toBe('5 * 3 * 2 and snake_case_name');
    expect(oneLine('By the\n**sea**')).toBe('By the sea');
  });

  it('says whether a text has marks', () => {
    expect(hasMarks('Plain words.\n\nMore.')).toBe(false);
    expect(hasMarks('By the **sea**')).toBe(true);
  });
});
