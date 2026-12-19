import { createBook } from '../book/create.js';
import { applyOps, type BookOp } from '../book/ops.js';
import type { Book } from '../book/types.js';
import type { PrinterProfile } from '../layout/layout.js';

/** A landscape photo of 6000 × 4000 pixels, and a portrait one. */
export const wide = (id: string, alt?: string) => ({
  id,
  width: 6000,
  height: 4000,
  ...(alt !== undefined ? { alt } : {}),
});
export const tall = (id: string, alt?: string) => ({
  id,
  width: 4000,
  height: 6000,
  ...(alt !== undefined ? { alt } : {}),
});

export const printer: PrinterProfile = {
  bleed: 3,
  safe: 10,
  minPpi: 300,
  pages: { min: 4, max: 200, multipleOf: 2 },
  spineWidth: (pages) => pages * 0.5,
  minSpineForText: 6,
};

/** A book of 210 × 210 mm with a cover, an opening page and three spreads: 8 pages. */
export function sampleBook(): Book {
  const ops: BookOp[] = [
    { op: 'addAsset', asset: wide('sea', 'The sea at dusk') },
    { op: 'addAsset', asset: wide('boat', 'A boat at the quay') },
    { op: 'addAsset', asset: tall('ida', 'Ida on the pier') },
    { op: 'addAsset', asset: tall('ole', 'Ole with a fish') },
    { op: 'setTemplate', at: { cover: 'sheet' }, template: 'cover-wrap' },
    {
      op: 'placePhoto',
      at: { cover: 'sheet', slot: 'photo' },
      asset: 'sea',
      focus: { x: 0.8, y: 0.5 },
    },
    { op: 'setText', at: { cover: 'sheet', slot: 'title' }, markdown: 'Summer' },
    { op: 'setText', at: { cover: 'sheet', slot: 'spine' }, markdown: 'Summer' },
    { op: 'setTemplate', at: { page: 'opening' }, template: 'title' },
    { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'By the **sea**' },
    { op: 'addSpread', spread: { id: 's1', kind: 'pages' } },
    { op: 'setTemplate', at: { spread: 's1', side: 'left' }, template: 'photo-caption' },
    { op: 'placePhoto', at: { spread: 's1', side: 'left', slot: 'photo' }, asset: 'boat' },
    {
      op: 'setText',
      at: { spread: 's1', side: 'left', slot: 'caption' },
      markdown: 'The quay, July',
    },
    { op: 'setTemplate', at: { spread: 's1', side: 'right' }, template: 'two-up' },
    { op: 'placePhoto', at: { spread: 's1', side: 'right', slot: 'a' }, asset: 'ida' },
    { op: 'placePhoto', at: { spread: 's1', side: 'right', slot: 'b' }, asset: 'ole' },
    { op: 'addSpread', spread: { id: 's2', kind: 'spread', template: 'spread-full', slots: {} } },
    { op: 'placePhoto', at: { spread: 's2', slot: 'photo' }, asset: 'sea' },
    { op: 'addSpread', spread: { id: 's3', kind: 'pages' } },
    { op: 'setTemplate', at: { spread: 's3', side: 'left' }, template: 'text' },
    { op: 'setText', at: { spread: 's3', side: 'left', slot: 'heading' }, markdown: 'Home again' },
    {
      op: 'setText',
      at: { spread: 's3', side: 'left', slot: 'body' },
      markdown: 'It rained.\n\nWe did not mind.',
    },
  ];
  return applyOps(createBook({ title: 'Summer', language: 'en' }), ops);
}
