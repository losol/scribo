import { describe, expect, it } from 'vitest';
import { createBook } from '../book/create.js';
import { applyOps, type BookOp } from '../book/ops.js';
import { fillAt } from '../book/places.js';
import type { Book } from '../book/types.js';
import { layoutBook } from '../layout/layout.js';
import { sampleBook, tall, wide } from '../testing/sample.js';
import { validateBook } from '../validate/validate.js';
import { placeContent, suggestFor, suggestionOps, suggestLayouts } from './suggest.js';

/** A book with three wide photos and three tall ones, and one empty spread. */
function album(): Book {
  const ops: BookOp[] = [
    ...['w1', 'w2', 'w3'].map((id): BookOp => ({ op: 'addAsset', asset: wide(id) })),
    ...['t1', 't2', 't3'].map((id): BookOp => ({ op: 'addAsset', asset: tall(id) })),
    { op: 'addSpread', spread: { id: 's1', kind: 'pages' } },
  ];
  return applyOps(createBook({ title: 'Album' }), ops);
}

const boxesOverlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width - 1e-6 &&
  b.x < a.x + a.width - 1e-6 &&
  a.y < b.y + b.height - 1e-6 &&
  b.y < a.y + a.height - 1e-6;

describe('suggestLayouts', () => {
  it('gives several layouts, best first, each a template with its slots filled', () => {
    const list = suggestLayouts(album(), { scope: 'page', photos: ['w1', 't1', 'w2'] });
    expect(list).toHaveLength(6);
    for (const one of list) {
      expect(one.template.scope).toBe('page');
      expect(one.template.id).toMatch(/^auto-[0-9a-z]+$/);
      const photos = one.template.slots.filter((slot) => slot.kind === 'photo');
      expect(photos.map((slot) => slot.name)).toEqual(['photo-1', 'photo-2', 'photo-3']);
      // Slot n holds photo n.
      expect(photos.map((slot) => one.slots[slot.name])).toEqual([
        { kind: 'photo', asset: 'w1' },
        { kind: 'photo', asset: 't1' },
        { kind: 'photo', asset: 'w2' },
      ]);
      expect(one.score).toBeGreaterThan(0);
      expect(one.score).toBeLessThanOrEqual(1);
    }
    const scores = list.map((one) => one.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(list.map((one) => one.template.id)).size).toBe(6);
  });

  it('gives the same suggestions for the same content', () => {
    const request = { scope: 'page' as const, photos: ['w1', 't1', 'w2', 't2'] };
    expect(suggestLayouts(album(), request)).toEqual(suggestLayouts(album(), request));
  });

  it('keeps every slot inside the area, on the grid, and no two on top of each other', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 't1', 'w2', 't2', 'w3'],
      texts: [
        { role: 'heading', markdown: 'By the sea' },
        { role: 'body', markdown: 'We came late, and the boat was already at the quay.' },
      ],
      count: 40,
    });
    expect(list.length).toBeGreaterThan(10);
    for (const { template } of list) {
      for (const slot of template.slots) {
        const { x, y, width, height } = slot.box;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(1 + 1e-6);
        expect(y + height).toBeLessThanOrEqual(1 + 1e-6);
        // Half cells of a grid of twelve.
        for (const value of [x, y, width, height]) {
          expect(Math.abs(value * 24 - Math.round(value * 24))).toBeLessThan(1e-4);
        }
      }
      template.slots.forEach((a, index) => {
        for (const b of template.slots.slice(index + 1)) {
          expect(boxesOverlap(a.box, b.box), `${a.name} and ${b.name}`).toBe(false);
        }
      });
    }
  });

  it('does not crop a photo that has the page to itself more than its shape asks', () => {
    const [first] = suggestLayouts(album(), { scope: 'page', photos: ['w1'] });
    expect(first?.template.slots).toHaveLength(1);
    expect(first?.parts.balance).toBe(1);
  });

  it('gives a photo that weighs more a larger share of the page', () => {
    const share = (weight: number) => {
      const [best] = suggestLayouts(album(), {
        scope: 'page',
        photos: ['w1', { asset: 't1', weight }, 'w2', 'w3'],
      });
      const areas = best!.template.slots.map((slot) => slot.box.width * slot.box.height);
      return areas[1]! / areas.reduce((a, b) => a + b, 0);
    };
    expect(share(1)).toBeLessThan(0.4);
    expect(share(4)).toBeGreaterThan(share(1) + 0.15);
  });

  it('puts a caption under the photos, as their caption', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 'w2'],
      texts: [{ role: 'caption', markdown: 'The quay in July.' }],
    });
    expect(list.length).toBeGreaterThan(0);
    for (const { template, slots } of list) {
      const caption = template.slots[template.slots.length - 1]!;
      expect(caption).toMatchObject({
        name: 'caption',
        kind: 'text',
        role: 'caption',
        captionOf: ['photo-1', 'photo-2'],
      });
      expect(slots.caption).toEqual({ kind: 'text', markdown: 'The quay in July.' });
      for (const photo of template.slots.slice(0, -1)) {
        expect(photo.box.y + photo.box.height).toBeLessThanOrEqual(caption.box.y + 1e-6);
        // A photo over its caption does not run off the foot of the paper.
        expect(photo.bleeds ?? []).not.toContain('bottom');
      }
    }
  });

  it('seats texts beside the photos, read first when above or to the left', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 't1'],
      texts: [
        { role: 'heading', markdown: 'Home again' },
        { role: 'body', markdown: 'It rained. We did not mind.' },
      ],
      count: 40,
    });
    const sides = new Set(list.map((one) => one.text));
    expect(sides).toEqual(new Set(['left', 'right', 'top', 'bottom']));
    for (const one of list) {
      const kinds = one.template.slots.map((slot) => slot.kind);
      const textFirst = one.text === 'top' || one.text === 'left';
      expect(kinds).toEqual(
        textFirst ? ['text', 'text', 'photo', 'photo'] : ['photo', 'photo', 'text', 'text']
      );
      const texts = one.template.slots.filter((slot) => slot.kind === 'text');
      expect(texts.map((slot) => slot.role)).toEqual(['heading', 'body']);
    }
  });

  it('gives every text room: none is cut when the suggestion is laid out', () => {
    const body = 'We came late, and the boat was already at the quay. '.repeat(6);
    let book = album();
    const list = suggestLayouts(book, {
      scope: 'page',
      photos: ['w1', 't1', 'w2'],
      texts: [
        { role: 'heading', markdown: 'By the sea' },
        { role: 'body', markdown: body },
      ],
      count: 12,
    });
    expect(list.length).toBeGreaterThan(3);
    list.forEach((one, index) => {
      const id = `x${index}`;
      book = applyOps(book, [
        { op: 'addSpread', spread: { id, kind: 'pages' } },
        ...suggestionOps({ spread: id, side: 'right' }, one),
      ]);
    });
    const texts = layoutBook(book, { target: 'screen' })
      .pages.flatMap((page) => page.items)
      .filter((item) => item.kind === 'text');
    expect(texts.length).toBe(list.length * 2);
    expect(texts.filter((item) => item.overflow)).toEqual([]);
  });

  it('lays out a spread on a grid of its own, and knows the fold', () => {
    const list = suggestLayouts(album(), {
      scope: 'spread',
      photos: ['w1', 't1', 'w2', 't2'],
      count: 20,
    });
    expect(list.length).toBeGreaterThan(5);
    for (const one of list) {
      expect(one.template.scope).toBe('spread');
      expect(one.parts.fold).toBeGreaterThan(0);
      expect(one.parts.fold).toBeLessThanOrEqual(1);
    }
    // A focus point at the fold costs.
    const centred = suggestLayouts(album(), { scope: 'spread', photos: ['w1'] });
    expect(centred[0]?.parts.fold).toBeLessThan(1);
  });

  it('lays out texts alone', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      texts: [{ role: 'title', markdown: 'Summer' }, { markdown: 'Six weeks by the water.' }],
    });
    expect(list.length).toBeGreaterThan(1);
    for (const one of list) {
      expect(one.arrangement).toBe('text');
      expect(one.template.slots.map((slot) => slot.role)).toEqual(['title', 'body']);
    }
  });

  it('scores a layout lower when it blows a photo up past the pixels it has', () => {
    const book = applyOps(album(), [
      { op: 'addAsset', asset: { id: 'small', width: 600, height: 400 } },
    ]);
    const [best] = suggestLayouts(book, { scope: 'page', photos: ['small'], minPpi: 300 });
    expect(best?.parts.ppi).toBe(0);
    const [fine] = suggestLayouts(book, { scope: 'page', photos: ['w1'], minPpi: 300 });
    expect(fine?.parts.ppi).toBe(1);
  });

  it('has nothing to suggest for nothing, and refuses what it cannot place', () => {
    expect(suggestLayouts(album(), { scope: 'page' })).toEqual([]);
    expect(suggestLayouts(album(), { scope: 'page', texts: [{ markdown: '  ' }] })).toEqual([]);
    expect(() => suggestLayouts(album(), { scope: 'page', photos: ['nobody'] })).toThrow(
      RangeError
    );
    const many = Array.from({ length: 17 }, () => 'w1');
    expect(() => suggestLayouts(album(), { scope: 'page', photos: many })).toThrow(RangeError);
  });

  it('takes as many as sixteen photos', () => {
    const many = Array.from({ length: 16 }, (_, index) => (index % 2 ? 't1' : 'w1'));
    const list = suggestLayouts(album(), { scope: 'page', photos: many });
    expect(list.length).toBeGreaterThan(0);
    expect(list[0]?.template.slots).toHaveLength(16);
  });
});

describe('suggestionOps', () => {
  it('sets a suggestion at a place: the template goes into the book, filled', () => {
    const book = album();
    const [best] = suggestLayouts(book, {
      scope: 'page',
      photos: [{ asset: 'w1', focus: { x: 0.2, y: 0.5 } }, 't1'],
      texts: [{ role: 'caption', markdown: 'Two of us.' }],
    });
    const at = { spread: 's1', side: 'left' } as const;
    const next = applyOps(book, suggestionOps(at, best!));
    expect(next.templates).toEqual([best!.template]);
    expect(fillAt(next, at)).toEqual({ template: best!.template.id, slots: best!.slots });
    expect(best!.slots['photo-1']).toEqual({
      kind: 'photo',
      asset: 'w1',
      focus: { x: 0.2, y: 0.5 },
    });
    const errors = validateBook(next).filter((issue) => issue.severity === 'error');
    expect(errors).toEqual([]);
  });

  it('can be set twice: the same template is not added again', () => {
    const book = album();
    const [best] = suggestLayouts(book, { scope: 'page', photos: ['w1', 't1'] });
    const once = applyOps(book, suggestionOps({ spread: 's1', side: 'left' }, best!));
    const twice = applyOps(once, suggestionOps({ spread: 's1', side: 'right' }, best!));
    expect(twice.templates).toHaveLength(1);
  });
});

describe('suggestFor', () => {
  it('reads what a place holds, in reading order', () => {
    const book = sampleBook();
    expect(placeContent(book, { spread: 's1', side: 'left' })).toEqual({
      photos: [{ asset: 'boat' }],
      texts: [{ markdown: 'The quay, July', role: 'caption' }],
    });
    expect(placeContent(book, { page: 'closing' })).toBeUndefined();
  });

  it('suggests other layouts for the same content', () => {
    const book = sampleBook();
    const at = { spread: 's1', side: 'right' } as const;
    const list = suggestFor(book, at);
    expect(list.length).toBeGreaterThan(1);
    const next = applyOps(book, suggestionOps(at, list[0]!));
    const shown = Object.values(fillAt(next, at)!.slots).map((content) =>
      content.kind === 'photo' ? content.asset : content.markdown
    );
    expect(shown).toEqual(['ida', 'ole']);
  });

  it('suggests for a whole spread, and nothing for a blank place or the cover', () => {
    const book = sampleBook();
    const list = suggestFor(book, { spread: 's2' });
    expect(list[0]?.template.scope).toBe('spread');
    expect(suggestFor(book, { page: 'closing' })).toEqual([]);
    expect(suggestFor(book, { cover: 'sheet' })).toEqual([]);
  });
});
