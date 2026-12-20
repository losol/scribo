import { describe, expect, it } from 'vitest';
import { cellsBox, gridTemplate, PAGE_GRID, SPREAD_GRID } from './grid.js';

describe('cellsBox', () => {
  it('gives cells as fractions of the area', () => {
    expect(cellsBox(PAGE_GRID, { column: 0, row: 0, columns: 12, rows: 12 })).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    expect(cellsBox(PAGE_GRID, { column: 6, row: 3, columns: 3, rows: 9 })).toEqual({
      x: 0.5,
      y: 0.25,
      width: 0.25,
      height: 0.75,
    });
    // On a spread the fold is a grid line.
    expect(cellsBox(SPREAD_GRID, { column: 12, row: 0, columns: 12, rows: 12 }).x).toBe(0.5);
  });

  it('refuses cells outside the grid', () => {
    expect(() => cellsBox(PAGE_GRID, { column: 8, row: 0, columns: 6, rows: 2 })).toThrow(
      RangeError
    );
    expect(() => cellsBox(PAGE_GRID, { column: 0, row: 0, columns: 0, rows: 2 })).toThrow(
      RangeError
    );
  });
});

describe('gridTemplate', () => {
  it('makes a photo and a text into slots, named in order', () => {
    const template = gridTemplate({
      id: 'mine',
      scope: 'page',
      blocks: [
        { kind: 'text', role: 'heading', cells: { column: 0, row: 0, columns: 12, rows: 2 } },
        {
          kind: 'photo',
          cells: { column: 0, row: 2, columns: 12, rows: 10 },
          bleeds: ['left', 'bottom', 'right'],
        },
        { kind: 'photo', name: 'inset', cells: { column: 8, row: 8, columns: 3, rows: 3 } },
      ],
    });
    expect(template).toEqual({
      id: 'mine',
      scope: 'page',
      slots: [
        {
          name: 'text-1',
          kind: 'text',
          role: 'heading',
          box: { x: 0, y: 0, width: 1, height: 2 / 12 },
        },
        {
          name: 'photo-1',
          kind: 'photo',
          box: { x: 0, y: 2 / 12, width: 1, height: 10 / 12 },
          bleeds: ['left', 'bottom', 'right'],
        },
        { name: 'inset', kind: 'photo', box: { x: 8 / 12, y: 8 / 12, width: 0.25, height: 0.25 } },
      ],
    });
  });

  it('makes a figure: a photo with its caption in the last row', () => {
    const template = gridTemplate({
      id: 'figure',
      scope: 'page',
      blocks: [
        {
          kind: 'figure',
          cells: { column: 0, row: 0, columns: 12, rows: 12 },
          bleeds: ['top', 'bottom'],
        },
      ],
    });
    expect(template.slots).toEqual([
      // The caption is below, so the photo does not run off the foot.
      {
        name: 'photo-1',
        kind: 'photo',
        box: { x: 0, y: 0, width: 1, height: 11 / 12 },
        bleeds: ['top'],
      },
      {
        name: 'caption-1',
        kind: 'text',
        role: 'caption',
        captionOf: ['photo-1'],
        box: { x: 0, y: 11 / 12, width: 1, height: 1 / 12 },
      },
    ]);
  });

  it('makes a matrix: photos in rows, with one caption for them all', () => {
    const template = gridTemplate({
      id: 'matrix',
      scope: 'page',
      blocks: [
        {
          kind: 'matrix',
          cells: { column: 0, row: 0, columns: 12, rows: 12 },
          rows: [2, 3],
          captionRows: 2,
        },
      ],
    });
    const photos = template.slots.filter((slot) => slot.kind === 'photo');
    expect(photos.map((slot) => slot.name)).toEqual([
      'photo-1',
      'photo-2',
      'photo-3',
      'photo-4',
      'photo-5',
    ]);
    expect(photos[1]?.box).toEqual({ x: 0.5, y: 0, width: 0.5, height: 5 / 12 });
    expect(photos[4]?.box.x).toBeCloseTo(2 / 3);
    expect(photos[4]?.box.y).toBeCloseTo(5 / 12);
    expect(template.slots[5]).toMatchObject({
      name: 'caption-1',
      role: 'caption',
      captionOf: photos.map((slot) => slot.name),
    });
  });

  it('uses a spread’s grid for a spread', () => {
    const template = gridTemplate({
      id: 'two',
      scope: 'spread',
      blocks: [{ kind: 'photo', cells: { column: 12, row: 0, columns: 12, rows: 12 } }],
    });
    expect(template.slots[0]?.box).toEqual({ x: 0.5, y: 0, width: 0.5, height: 1 });
  });

  it('refuses what does not fit, and two slots of one name', () => {
    const cells = { column: 0, row: 0, columns: 12, rows: 12 };
    expect(() =>
      gridTemplate({ id: 'x', scope: 'page', blocks: [{ kind: 'figure', cells, captionRows: 12 }] })
    ).toThrow(RangeError);
    expect(() =>
      gridTemplate({ id: 'x', scope: 'page', blocks: [{ kind: 'matrix', cells, rows: [] }] })
    ).toThrow(RangeError);
    expect(() =>
      gridTemplate({
        id: 'x',
        scope: 'page',
        blocks: [
          { kind: 'photo', cells, name: 'a' },
          { kind: 'photo', cells, name: 'a' },
        ],
      })
    ).toThrow(RangeError);
  });
});
