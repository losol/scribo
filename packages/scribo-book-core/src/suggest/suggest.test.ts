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

// Boxes are rounded to six decimals, so two that meet may differ in the last.
const boxesOverlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width - 1e-5 &&
  b.x < a.x + a.width - 1e-5 &&
  a.y < b.y + b.height - 1e-5 &&
  b.y < a.y + a.height - 1e-5;

describe('suggestLayouts', () => {
  it('gives several layouts, best first, each a template with its slots filled', () => {
    const list = suggestLayouts(album(), { scope: 'page', photos: ['w1', 't1', 'w2'] });
    expect(list).toHaveLength(4);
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
    expect(new Set(list.map((one) => one.template.id)).size).toBe(list.length);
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
        // Half cells of a grid of twelve; a heading over its text is cut to a quarter.
        for (const value of [x, y, width, height]) {
          expect(Math.abs(value * 48 - Math.round(value * 48))).toBeLessThan(1e-4);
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

  it('puts a photo’s own caption under that photo, as one figure', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', { asset: 't1', caption: 'Ida on the pier.' }, 'w2'],
      count: 30,
    });
    expect(list.length).toBeGreaterThan(2);
    for (const { template, slots } of list) {
      expect(template.slots.map((slot) => slot.name)).toEqual([
        'photo-1',
        'photo-2',
        'caption-2',
        'photo-3',
      ]);
      const photo = template.slots[1]!;
      const caption = template.slots[2]!;
      expect(caption).toMatchObject({ kind: 'text', role: 'caption', captionOf: ['photo-2'] });
      expect(slots['caption-2']).toEqual({ kind: 'text', markdown: 'Ida on the pier.' });
      // Right under its photo, and no wider.
      expect(caption.box.y).toBeCloseTo(photo.box.y + photo.box.height, 5);
      expect(caption.box.x).toBeCloseTo(photo.box.x, 5);
      expect(caption.box.width).toBeLessThanOrEqual(photo.box.width + 1e-6);
      expect(photo.bleeds ?? []).not.toContain('bottom');
    }
  });

  it('takes captions for all the photos, and one for the page beside them', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: [
        { asset: 'w1', caption: 'One.' },
        { asset: 't1', caption: 'Two.' },
        { asset: 'w2', caption: 'Three.' },
      ],
      texts: [
        { role: 'title', markdown: 'Summer' },
        { role: 'body', markdown: 'Six weeks by the water.' },
        { role: 'caption', markdown: 'All of July.' },
      ],
      count: 30,
    });
    expect(list.length).toBeGreaterThan(5);
    for (const { template } of list) {
      const captions = template.slots.filter((slot) => slot.role === 'caption');
      expect(captions.map((slot) => slot.name).sort()).toEqual([
        'caption',
        'caption-1',
        'caption-2',
        'caption-3',
      ]);
      expect(captions.find((slot) => slot.name === 'caption')?.captionOf).toHaveLength(3);
      template.slots.forEach((a, index) => {
        for (const b of template.slots.slice(index + 1)) {
          expect(boxesOverlap(a.box, b.box), `${a.name} and ${b.name}`).toBe(false);
        }
      });
    }
  });

  it('stands a heading close over the text it heads', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 't1'],
      texts: [
        { role: 'heading', markdown: 'Home again' },
        { role: 'body', markdown: 'It rained. We did not mind.' },
      ],
      count: 40,
    });
    const rowHeight = 1 / 12;
    for (const one of list.filter((each) => each.text !== 'around')) {
      const [heading, body] = one.template.slots.filter((slot) => slot.kind === 'text');
      // The text starts where the heading's box ends, and that box is no taller than it must be.
      expect(body!.box.y).toBeCloseTo(heading!.box.y + heading!.box.height, 5);
      expect(heading!.box.height).toBeLessThanOrEqual(rowHeight * 0.75 + 1e-6);
    }
  });

  it('can put a title above the photos and the description below', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 't1', 'w2'],
      texts: [
        { role: 'title', markdown: 'Summer' },
        { role: 'body', markdown: 'Six weeks by the water.' },
      ],
      count: 40,
    });
    const around = list.filter((one) => one.text === 'around');
    expect(around.length).toBeGreaterThan(0);
    for (const { template } of around) {
      const slots = template.slots;
      expect(slots[0]?.role).toBe('title');
      expect(slots[slots.length - 1]?.role).toBe('body');
      const photos = slots.filter((slot) => slot.kind === 'photo');
      for (const photo of photos) {
        expect(photo.box.y).toBeGreaterThanOrEqual(slots[0]!.box.y + slots[0]!.box.height);
        expect(photo.box.y + photo.box.height).toBeLessThanOrEqual(
          slots[slots.length - 1]!.box.y + 1e-6
        );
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
    expect(sides).toEqual(new Set(['left', 'right', 'top', 'bottom', 'around']));
    for (const one of list) {
      const kinds = one.template.slots.map((slot) => slot.kind);
      const textFirst = one.text === 'top' || one.text === 'left';
      expect(kinds).toEqual(
        one.text === 'around'
          ? ['text', 'photo', 'photo', 'text']
          : textFirst
            ? ['text', 'text', 'photo', 'photo']
            : ['photo', 'photo', 'text', 'text']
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
    expect(list.length).toBeGreaterThan(1);
    for (const one of list) {
      expect(one.template.scope).toBe('spread');
      expect(one.parts.fold).toBeGreaterThan(0);
      expect(one.parts.fold).toBeLessThanOrEqual(1);
    }
    // A focus point at the fold costs.
    const centred = suggestLayouts(album(), { scope: 'spread', photos: ['w1'] });
    expect(centred[0]?.parts.fold).toBeLessThan(1);
  });

  it('keeps a line straight across photos with a caption and without', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', { asset: 't1', caption: 'Ida on the pier.' }, 'w2', 't2'],
      count: 40,
    });
    expect(list.length).toBeGreaterThan(0);
    for (const { template } of list) {
      const photos = template.slots.filter((slot) => slot.kind === 'photo');
      const captioned = photos.find((slot) => slot.name === 'photo-2');
      const caption = template.slots.find((slot) => slot.captionOf?.includes('photo-2'));
      expect(captioned && caption).toBeTruthy();
      const foot = captioned!.box.y + captioned!.box.height;
      // No photo ends in the caption's band: one that would have, ends where the captioned one does.
      const end = caption!.box.y + caption!.box.height;
      for (const photo of photos) {
        const at = photo.box.y + photo.box.height;
        expect(at > foot + 1e-5 && at < end + 1e-5).toBe(false);
      }
    }
  });

  it('keeps photos with captions inside the margins', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: [{ asset: 'w1', caption: 'The quay.' }, 'w2', 't1'],
      count: 40,
    });
    expect(list.every((one) => !one.bleed)).toBe(true);
    const plain = suggestLayouts(album(), { scope: 'page', photos: ['w1', 'w2', 't1'], count: 40 });
    expect(plain.some((one) => one.bleed)).toBe(true);
  });

  it('seats four photos in a grid whose lines run through', () => {
    const list = suggestLayouts(album(), {
      scope: 'page',
      photos: ['w1', 'w2', 'w3', 't1'],
      count: 40,
    });
    const grid = list.find((one) => one.arrangement === 'grid' && !one.bleed);
    expect(grid).toBeDefined();
    const [a, b, c, d] = grid!.template.slots.map((slot) => slot.box);
    expect(c!.x).toBeCloseTo(a!.x, 5);
    expect(c!.width).toBeCloseTo(a!.width, 5);
    expect(d!.x).toBeCloseTo(b!.x, 5);
    expect(b!.y).toBeCloseTo(a!.y, 5);
    expect(d!.y).toBeCloseTo(c!.y, 5);
    expect(grid!.parts.lines).toBe(1);
  });

  it('gives few, and no two that look alike', () => {
    const near = (a: number, b: number) => Math.abs(a - b) < 0.09;
    for (const photos of [['w1'], ['w1', 't1'], ['w1', 't1', 'w2', 't2', 'w3', 't3']]) {
      const list = suggestLayouts(album(), { scope: 'page', photos });
      expect(list.length).toBeGreaterThan(0);
      expect(list.length).toBeLessThanOrEqual(4);
      expect(list.every((one) => one.score >= list[0]!.score - 0.15)).toBe(true);
      list.forEach((one, index) => {
        for (const other of list.slice(index + 1)) {
          const same =
            one.bleed === other.bleed &&
            one.template.slots.every((slot, at) => {
              const box = other.template.slots[at]!.box;
              return (
                near(slot.box.x, box.x) &&
                near(slot.box.y, box.y) &&
                near(slot.box.width, box.width) &&
                near(slot.box.height, box.height)
              );
            });
          expect(same).toBe(false);
        }
      });
    }
  });

  it('centres no text: every style of the standard theme starts at the left', () => {
    const styles = Object.values(createBook({ title: 'Album' }).theme.text);
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.every((style) => style.align === 'start')).toBe(true);
    const list = suggestLayouts(album(), {
      scope: 'page',
      texts: [{ role: 'title', markdown: 'Summer' }, { markdown: 'Six weeks by the water.' }],
    });
    for (const { template } of list) {
      expect(template.slots.every((slot) => slot.box.x < 1e-6)).toBe(true);
    }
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

describe('a whole photo', () => {
  it('gets a slot of its own shape, inside the margins, with its caption right under it', () => {
    const request = {
      scope: 'page' as const,
      photos: ['w1', { asset: 't1', whole: true, caption: 'All of it.' }, 'w2'],
    };
    const list = suggestLayouts(album(), request);
    expect(list.length).toBeGreaterThan(0);
    for (const suggestion of list) {
      expect(suggestion.bleed).toBe(false);
      const book = applyOps(album(), suggestionOps({ spread: 's1', side: 'right' }, suggestion));
      const items = layoutBook(book, { target: 'screen' }).pages.flatMap((page) => page.items);
      const photo = items.find((item) => item.kind === 'photo' && item.asset === 't1');
      const caption = items.find((item) => item.kind === 'text' && item.role === 'caption');
      if (photo?.kind !== 'photo' || caption?.kind !== 'text') throw new Error('Not placed.');
      expect(photo.clip.width / photo.clip.height).toBeCloseTo(4000 / 6000, 1);
      expect(photo.image.width).toBeCloseTo(photo.clip.width, 0);
      expect(Math.abs(caption.box.x - photo.clip.x)).toBeLessThanOrEqual(book.theme.gap / 2 + 1e-6);
      expect(caption.box.y).toBeGreaterThanOrEqual(photo.clip.y + photo.clip.height - 1e-6);
      expect(caption.box.y - (photo.clip.y + photo.clip.height)).toBeLessThan(4);
    }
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
      // The caption is the boat's own, so it goes with the photo.
      photos: [{ asset: 'boat', caption: 'The quay, July' }],
      texts: [],
    });
    expect(placeContent(book, { page: 'closing' })).toBeUndefined();
  });

  it('keeps a photo’s caption with it when a page is laid out again', () => {
    const book = sampleBook();
    const at = { spread: 's1', side: 'left' } as const;
    const [best] = suggestFor(book, at);
    const next = applyOps(book, suggestionOps(at, best!));
    expect(fillAt(next, at)?.slots).toEqual({
      'photo-1': { kind: 'photo', asset: 'boat' },
      'caption-1': { kind: 'text', markdown: 'The quay, July' },
    });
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
