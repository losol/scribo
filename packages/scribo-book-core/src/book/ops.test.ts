// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Template } from '../templates/types.js';
import { sampleBook, wide } from '../testing/sample.js';
import { createBook } from './create.js';
import { applyOp, applyOps, type BookOp, BookOpError, carrySlots } from './ops.js';
import { fillAt } from './places.js';
import { pageCount, pageOf } from './types.js';

const code = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    if (error instanceof BookOpError) return error.code;
    throw error;
  }
  return 'no error';
};

describe('applyOp', () => {
  it('leaves the book it was given as it was', () => {
    const book = sampleBook();
    const before = JSON.stringify(book);
    applyOp(book, { op: 'removeSpread', spread: 's2' });
    applyOp(book, { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'Other' });
    expect(JSON.stringify(book)).toBe(before);
  });

  it('gives a book that is plain JSON', () => {
    const book = sampleBook();
    expect(JSON.parse(JSON.stringify(book))).toEqual(book);
  });

  it('counts the opening and closing pages and two per spread', () => {
    const book = sampleBook();
    expect(pageCount(createBook({ title: 'Empty' }))).toBe(2);
    expect(pageCount(book)).toBe(8);
    expect(pageOf(book, { page: 'opening' })).toBe(1);
    expect(pageOf(book, { spread: 's1', side: 'left' })).toBe(2);
    expect(pageOf(book, { spread: 's2' })).toBe(4);
    expect(pageOf(book, { spread: 's3', side: 'right' })).toBe(7);
    expect(pageOf(book, { page: 'closing' })).toBe(8);
  });

  it('adds a spread last, or before another, and moves one', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'addSpread', spread: { id: 's4', kind: 'pages' }, before: 's1' });
    expect(book.spreads.map((spread) => spread.id)).toEqual(['s4', 's1', 's2', 's3']);
    book = applyOp(book, { op: 'moveSpread', spread: 's4' });
    expect(book.spreads.map((spread) => spread.id)).toEqual(['s1', 's2', 's3', 's4']);
    book = applyOp(book, { op: 'moveSpread', spread: 's3', before: 's1' });
    expect(book.spreads.map((spread) => spread.id)).toEqual(['s3', 's1', 's2', 's4']);
    // Whole spreads keep both sides wherever they go.
    expect(fillAt(book, { spread: 's3', side: 'left' })?.template).toBe('text');
  });

  it('refuses what cannot be', () => {
    const book = sampleBook();
    const refused = (op: BookOp) => code(() => applyOp(book, op));
    expect(refused({ op: 'addAsset', asset: wide('sea') })).toBe('asset-exists');
    expect(refused({ op: 'addAsset', asset: { id: 'x', width: 0, height: 10 } })).toBe(
      'invalid-value'
    );
    expect(refused({ op: 'removeAsset', asset: 'sea' })).toBe('asset-in-use');
    expect(refused({ op: 'removeAsset', asset: 'nope' })).toBe('unknown-asset');
    expect(refused({ op: 'addSpread', spread: { id: 's1', kind: 'pages' } })).toBe('spread-exists');
    expect(refused({ op: 'moveSpread', spread: 's1', before: 'nope' })).toBe('unknown-spread');
    expect(refused({ op: 'setTemplate', at: { spread: 's1' }, template: 'photo' })).toBe(
      'wrong-scope'
    );
    expect(
      refused({ op: 'setTemplate', at: { spread: 's1', side: 'left' }, template: 'spread-full' })
    ).toBe('wrong-scope');
    expect(refused({ op: 'setTemplate', at: { cover: 'spine' }, template: 'photo' })).toBe(
      'wrong-scope'
    );
    expect(refused({ op: 'setTemplate', at: { page: 'closing' }, template: 'nope' })).toBe(
      'unknown-template'
    );
    expect(
      refused({ op: 'placePhoto', at: { page: 'closing', slot: 'photo' }, asset: 'sea' })
    ).toBe('blank-place');
    expect(
      refused({ op: 'placePhoto', at: { spread: 's1', side: 'left', slot: 'nope' }, asset: 'sea' })
    ).toBe('unknown-slot');
    expect(
      refused({
        op: 'placePhoto',
        at: { spread: 's1', side: 'left', slot: 'caption' },
        asset: 'sea',
      })
    ).toBe('wrong-kind');
    expect(
      refused({ op: 'setText', at: { spread: 's1', side: 'left', slot: 'photo' }, markdown: 'x' })
    ).toBe('wrong-kind');
    expect(refused({ op: 'placePhoto', at: { spread: 's2', slot: 'photo' }, asset: 'nope' })).toBe(
      'unknown-asset'
    );
    expect(
      refused({ op: 'placePhoto', at: { spread: 's2', slot: 'photo' }, asset: 'sea', zoom: 0.5 })
    ).toBe('invalid-value');
    expect(
      refused({
        op: 'placePhoto',
        at: { spread: 's2', slot: 'photo' },
        asset: 'sea',
        focus: { x: 2, y: 0 },
      })
    ).toBe('invalid-value');
    expect(
      refused({
        op: 'addSpread',
        spread: {
          id: 's9',
          kind: 'spread',
          template: 'spread-full',
          slots: { photo: { kind: 'photo', asset: 'nope' } },
        },
      })
    ).toBe('unknown-asset');
  });

  it('removes an asset once nothing shows it', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'clearSlot', at: { spread: 's1', side: 'left', slot: 'photo' } });
    book = applyOp(book, { op: 'removeAsset', asset: 'boat' });
    expect(book.assets.boat).toBeUndefined();
  });

  it('updates an asset and takes a field away with undefined', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'updateAsset', asset: 'sea', changes: { alt: '' } });
    expect(book.assets.sea?.alt).toBe('');
    book = applyOp(book, { op: 'updateAsset', asset: 'sea', changes: { alt: undefined } });
    expect(book.assets.sea && 'alt' in book.assets.sea).toBe(false);
  });

  it('merges a theme, text styles by name', () => {
    const book = applyOp(sampleBook(), {
      op: 'setTheme',
      theme: {
        gap: 5,
        text: {
          caption: { font: 'body', size: 8, weight: 'regular', lineHeight: 1.3, align: 'center' },
        },
      },
    });
    expect(book.theme.gap).toBe(5);
    expect(book.theme.text.caption?.align).toBe('center');
    expect(book.theme.text.title).toBeDefined();
    expect(book.theme.fonts.body).toBe('Source Sans 3');
  });
});

describe('setTemplate', () => {
  it('keeps content in slots of the same name and kind', () => {
    let book = sampleBook();
    book = applyOp(book, {
      op: 'setTemplate',
      at: { spread: 's1', side: 'left' },
      template: 'photo',
    });
    const fill = fillAt(book, { spread: 's1', side: 'left' });
    expect(fill?.template).toBe('photo');
    expect(fill?.slots.photo).toEqual({ kind: 'photo', asset: 'boat' });
    // The caption found no slot and is dropped; the photo's asset stays in the book either way.
    expect(Object.keys(fill?.slots ?? {})).toEqual(['photo']);
  });

  it('fills other slots of the same kind with what is left, in reading order', () => {
    let book = sampleBook();
    book = applyOp(book, {
      op: 'setTemplate',
      at: { spread: 's1', side: 'right' },
      template: 'two-stacked',
    });
    expect(fillAt(book, { spread: 's1', side: 'right' })?.slots).toEqual({
      a: { kind: 'photo', asset: 'ida' },
      b: { kind: 'photo', asset: 'ole' },
    });
    book = applyOp(book, {
      op: 'setTemplate',
      at: { spread: 's1', side: 'right' },
      template: 'photo-caption',
    });
    expect(fillAt(book, { spread: 's1', side: 'right' })?.slots).toEqual({
      photo: { kind: 'photo', asset: 'ida' },
    });
    expect(book.assets.ole).toBeDefined();
  });

  it('makes two pages one spread, taking the content of both, and back', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'setTemplate', at: { spread: 's1' }, template: 'spread-full' });
    const spread = book.spreads.find((candidate) => candidate.id === 's1');
    expect(spread).toEqual({
      id: 's1',
      kind: 'spread',
      template: 'spread-full',
      slots: { photo: { kind: 'photo', asset: 'boat' } },
    });
    book = applyOp(book, {
      op: 'setTemplate',
      at: { spread: 's1', side: 'right' },
      template: 'photo',
    });
    expect(book.spreads.find((candidate) => candidate.id === 's1')).toEqual({
      id: 's1',
      kind: 'pages',
      right: { template: 'photo', slots: { photo: { kind: 'photo', asset: 'boat' } } },
    });
  });

  it('turns the cover from a sheet into panels and back', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'setTemplate', at: { cover: 'front' }, template: 'full-bleed' });
    expect(book.cover).toEqual({
      kind: 'panels',
      front: {
        template: 'full-bleed',
        slots: { photo: { kind: 'photo', asset: 'sea', focus: { x: 0.8, y: 0.5 } } },
      },
    });
    book = applyOp(book, { op: 'setTemplate', at: { cover: 'spine' }, template: 'spine-title' });
    book = applyOp(book, {
      op: 'setText',
      at: { cover: 'spine', slot: 'title' },
      markdown: 'Summer',
    });
    book = applyOp(book, { op: 'setTemplate', at: { cover: 'sheet' }, template: 'cover-wrap' });
    expect(book.cover.kind).toBe('sheet');
    if (book.cover.kind === 'sheet') {
      expect(book.cover.slots.photo).toMatchObject({ asset: 'sea' });
      // A slot's name is tried before its role: the spine's `title` goes to the wrap's `title`.
      expect(book.cover.slots.title).toEqual({ kind: 'text', markdown: 'Summer' });
      expect(book.cover.slots.spine).toBeUndefined();
    }
  });

  it('clears a place', () => {
    let book = sampleBook();
    book = applyOp(book, { op: 'clearPlace', at: { page: 'opening' } });
    expect(book.opening).toBeUndefined();
    book = applyOp(book, { op: 'clearPlace', at: { spread: 's2' } });
    expect(book.spreads.find((candidate) => candidate.id === 's2')).toEqual({
      id: 's2',
      kind: 'pages',
    });
    book = applyOp(book, { op: 'clearPlace', at: { cover: 'sheet' } });
    expect(book.cover).toEqual({ kind: 'panels' });
  });

  it('carries a text to a slot of its role before any other', () => {
    const slots = carrySlots(
      [
        { name: 'x', content: { kind: 'text', markdown: 'Body' }, role: 'body' },
        { name: 'y', content: { kind: 'text', markdown: 'Head' }, role: 'heading' },
      ],
      {
        id: 't',
        scope: 'page',
        slots: [
          {
            name: 'heading',
            kind: 'text',
            role: 'heading',
            box: { x: 0, y: 0, width: 1, height: 0.2 },
          },
          {
            name: 'body',
            kind: 'text',
            role: 'body',
            box: { x: 0, y: 0.2, width: 1, height: 0.8 },
          },
        ],
      }
    );
    expect(slots.heading).toEqual({ kind: 'text', markdown: 'Head' });
    expect(slots.body).toEqual({ kind: 'text', markdown: 'Body' });
  });
});

describe('applyOps', () => {
  it('applies all or none, and says which was refused', () => {
    const book = sampleBook();
    const ops: BookOp[] = [
      { op: 'setTitle', title: 'Autumn' },
      { op: 'removeSpread', spread: 'nope' },
    ];
    let caught: unknown;
    try {
      applyOps(book, ops);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(BookOpError);
    expect((caught as BookOpError).index).toBe(1);
    expect((caught as BookOpError).code).toBe('unknown-spread');
    expect(book.title).toBe('Summer');
  });

  it("takes templates of the app's own", () => {
    const templates = [
      {
        id: 'mine',
        scope: 'page' as const,
        slots: [{ name: 'p', kind: 'photo' as const, box: { x: 0, y: 0, width: 1, height: 1 } }],
      },
    ];
    const book = applyOps(
      sampleBook(),
      [
        { op: 'setTemplate', at: { page: 'closing' }, template: 'mine' },
        { op: 'placePhoto', at: { page: 'closing', slot: 'p' }, asset: 'ole' },
      ],
      { templates }
    );
    expect(book.closing?.slots.p).toEqual({ kind: 'photo', asset: 'ole' });
    expect(
      code(() =>
        applyOp(sampleBook(), { op: 'setTemplate', at: { page: 'closing' }, template: 'mine' })
      )
    ).toBe('unknown-template');
  });
});

describe('templates of the book’s own', () => {
  const half: Template = {
    id: 'half',
    scope: 'page',
    slots: [{ name: 'photo', kind: 'photo', box: { x: 0, y: 0, width: 1, height: 0.5 } }],
  };
  const code = (run: () => unknown) => {
    try {
      run();
    } catch (error) {
      if (error instanceof BookOpError) return error.code;
      throw error;
    }
    return undefined;
  };

  it('adds a template to the book, and sets it like any other', () => {
    const book = applyOps(sampleBook(), [
      { op: 'addTemplate', template: half },
      { op: 'setTemplate', at: { spread: 's1', side: 'left' }, template: 'half' },
    ]);
    expect(book.templates).toEqual([half]);
    expect(fillAt(book, { spread: 's1', side: 'left' })).toMatchObject({
      template: 'half',
      slots: { photo: { kind: 'photo', asset: 'boat' } },
    });
  });

  it('changes nothing when the same template is added again', () => {
    const once = applyOp(sampleBook(), { op: 'addTemplate', template: half });
    expect(applyOp(once, { op: 'addTemplate', template: { ...half } })).toBe(once);
  });

  it('refuses another template under a taken id, the built-in ones too', () => {
    const once = applyOp(sampleBook(), { op: 'addTemplate', template: half });
    const other = { ...half, scope: 'spread' as const };
    expect(code(() => applyOp(once, { op: 'addTemplate', template: other }))).toBe(
      'template-exists'
    );
    expect(
      code(() => applyOp(once, { op: 'addTemplate', template: { ...half, id: 'photo' } }))
    ).toBe('template-exists');
  });

  it('refuses a template that cannot be drawn', () => {
    const bad = (template: Template) =>
      code(() => applyOp(sampleBook(), { op: 'addTemplate', template }));
    expect(bad({ ...half, id: '' })).toBe('invalid-value');
    const slot = half.slots[0]!;
    expect(bad({ ...half, slots: [slot, slot] })).toBe('invalid-value');
    expect(
      bad({ ...half, slots: [{ ...slot, box: { x: 0.5, y: 0, width: 0.6, height: 1 } }] })
    ).toBe('invalid-value');
    expect(bad({ ...half, slots: [{ ...slot, box: { x: 0, y: 0, width: 0, height: 1 } }] })).toBe(
      'invalid-value'
    );
  });

  it('takes a template away, but not one that is set', () => {
    const added = applyOp(sampleBook(), { op: 'addTemplate', template: half });
    const removed = applyOp(added, { op: 'removeTemplate', template: 'half' });
    expect(removed.templates).toBeUndefined();
    const set = applyOp(added, {
      op: 'setTemplate',
      at: { spread: 's1', side: 'left' },
      template: 'half',
    });
    expect(code(() => applyOp(set, { op: 'removeTemplate', template: 'half' }))).toBe(
      'template-in-use'
    );
    expect(code(() => applyOp(added, { op: 'removeTemplate', template: 'photo' }))).toBe(
      'unknown-template'
    );
  });
});
