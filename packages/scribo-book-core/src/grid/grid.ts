// A grid and blocks: a way to make a template without counting fractions.
// The area a template covers (a page inside its margins, or both pages of a
// spread) is cut into columns and rows; a block takes a rectangle of cells
// and becomes one slot or several. What comes out is an ordinary template,
// so the layout, the reader and the print know nothing of grids.

import type { Box, SlotName, TemplateId, TextRole } from '../book/types.js';
import type { Edge, SlotSpec, Template } from '../templates/types.js';

export interface Grid {
  columns: number;
  rows: number;
}

/** Twelve by twelve: it halves, thirds, quarters and sixths. */
export const PAGE_GRID: Grid = { columns: 12, rows: 12 };

/** A spread: twelve columns a page, so the fold is a grid line. */
export const SPREAD_GRID: Grid = { columns: 24, rows: 12 };

/** A rectangle of cells, counted from 0 at the top left. Halves are allowed. */
export interface Cells {
  column: number;
  row: number;
  columns: number;
  rows: number;
}

interface Named {
  /** The slot's name, where the default (`photo-1`, `text-1`, `caption-1`, counted through the template) will not do. */
  name?: SlotName;
}

export type Block =
  /** One photo. An edge in `bleeds` runs to the paper's edge. */
  | (Named & { kind: 'photo'; cells: Cells; bleeds?: readonly Edge[] })
  /** One text. `body` when no role is given. */
  | (Named & { kind: 'text'; cells: Cells; role?: TextRole })
  /** A photo with its caption below it, in the block's last rows: one figure. */
  | (Named & { kind: 'figure'; cells: Cells; captionRows?: number; bleeds?: readonly Edge[] })
  /**
   * Several photos in rows: `rows` says how many in each, so `[2, 3]` is two
   * over three. With `captionRows`, one caption for them all below.
   */
  | { kind: 'matrix'; cells: Cells; rows: readonly number[]; captionRows?: number };

export interface GridTemplate {
  id: TemplateId;
  scope: 'page' | 'spread';
  /** `PAGE_GRID` or `SPREAD_GRID`, by the scope, when not given. */
  grid?: Grid;
  /** In reading order. */
  blocks: readonly Block[];
}

/** The cells as a box in fractions of the grid's area. Throws `RangeError` for cells outside it. */
export function cellsBox(grid: Grid, cells: Cells): Box {
  const { column, row, columns, rows } = cells;
  const fits =
    column >= 0 &&
    row >= 0 &&
    columns > 0 &&
    rows > 0 &&
    column + columns <= grid.columns + 1e-9 &&
    row + rows <= grid.rows + 1e-9;
  if (!fits) {
    throw new RangeError(
      `Cells ${columns} × ${rows} at column ${column}, row ${row} are not inside a grid of ${grid.columns} × ${grid.rows}.`
    );
  }
  return {
    x: column / grid.columns,
    y: row / grid.rows,
    width: columns / grid.columns,
    height: rows / grid.rows,
  };
}

/** A template from blocks on a grid. Throws `RangeError` for a block that does not fit. */
export function gridTemplate(spec: GridTemplate): Template {
  const grid = spec.grid ?? (spec.scope === 'spread' ? SPREAD_GRID : PAGE_GRID);
  const slots: SlotSpec[] = [];
  const count = { photo: 0, text: 0, caption: 0 };
  const name = (kind: keyof typeof count, given?: SlotName) => {
    count[kind] += 1;
    return given ?? `${kind}-${count[kind]}`;
  };
  const bleeding = (edges: readonly Edge[] | undefined) =>
    edges && edges.length > 0 ? { bleeds: [...edges] } : {};

  /** Splits a block into its photos' cells and its caption's, the caption in the last rows. */
  const withCaption = (cells: Cells, captionRows: number | undefined) => {
    const below = captionRows ?? 0;
    if (below < 0 || below >= cells.rows) {
      throw new RangeError(`A caption of ${below} rows does not fit in a block of ${cells.rows}.`);
    }
    const photos: Cells = { ...cells, rows: cells.rows - below };
    const caption: Cells | undefined =
      below > 0 ? { ...cells, row: cells.row + photos.rows, rows: below } : undefined;
    return { photos, caption };
  };

  for (const block of spec.blocks) {
    if (block.kind === 'photo') {
      slots.push({
        name: name('photo', block.name),
        kind: 'photo',
        box: cellsBox(grid, block.cells),
        ...bleeding(block.bleeds),
      });
    } else if (block.kind === 'text') {
      slots.push({
        name: name('text', block.name),
        kind: 'text',
        box: cellsBox(grid, block.cells),
        role: block.role ?? 'body',
      });
    } else if (block.kind === 'figure') {
      const { photos, caption } = withCaption(block.cells, block.captionRows ?? 1);
      const photo = name('photo', block.name);
      slots.push({
        name: photo,
        kind: 'photo',
        box: cellsBox(grid, photos),
        // The caption is below, so the photo cannot run off the foot of the paper.
        ...bleeding(block.bleeds?.filter((edge) => edge !== 'bottom')),
      });
      if (caption) {
        slots.push({
          name: name('caption'),
          kind: 'text',
          role: 'caption',
          captionOf: [photo],
          box: cellsBox(grid, caption),
        });
      }
    } else {
      const { photos, caption } = withCaption(block.cells, block.captionRows);
      if (block.rows.length === 0 || block.rows.some((n) => !(n >= 1) || !Number.isInteger(n))) {
        throw new RangeError('A matrix needs rows, each of one photo or more.');
      }
      const height = photos.rows / block.rows.length;
      const names: SlotName[] = [];
      block.rows.forEach((inRow, rowIndex) => {
        const width = photos.columns / inRow;
        for (let index = 0; index < inRow; index++) {
          const photo = name('photo');
          names.push(photo);
          slots.push({
            name: photo,
            kind: 'photo',
            box: cellsBox(grid, {
              column: photos.column + index * width,
              row: photos.row + rowIndex * height,
              columns: width,
              rows: height,
            }),
          });
        }
      });
      if (caption) {
        slots.push({
          name: name('caption'),
          kind: 'text',
          role: 'caption',
          captionOf: names,
          box: cellsBox(grid, caption),
        });
      }
    }
  }

  const seen = new Set<string>();
  for (const slot of slots) {
    if (seen.has(slot.name)) throw new RangeError(`Two slots are named «${slot.name}».`);
    seen.add(slot.name);
  }
  return { id: spec.id, scope: spec.scope, slots };
}
