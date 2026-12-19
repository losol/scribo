import {
  type Asset,
  applyOps,
  type Book,
  type BookOp,
  createBook,
} from '@eventuras/scribo-book-core/book';

const wide = (id: string, alt?: string): Asset => ({
  id,
  width: 6000,
  height: 4000,
  ...(alt !== undefined ? { alt } : {}),
});
const tall = (id: string, alt?: string): Asset => ({
  id,
  width: 1000,
  height: 1500,
  ...(alt !== undefined ? { alt } : {}),
});

/** A book of 210 × 210 mm with a cover, a title page and three spreads: 8 pages. */
export function sampleBook(): Book {
  const ops: BookOp[] = [
    { op: 'addAsset', asset: wide('sea', 'The sea at dusk') },
    { op: 'addAsset', asset: wide('boat', 'A boat at the quay') },
    { op: 'addAsset', asset: tall('ida', 'Ida on the pier') },
    { op: 'addAsset', asset: tall('ole') },
    { op: 'setTemplate', at: { cover: 'sheet' }, template: 'cover-wrap-blurb' },
    { op: 'placePhoto', at: { cover: 'sheet', slot: 'photo' }, asset: 'sea' },
    { op: 'setText', at: { cover: 'sheet', slot: 'title' }, markdown: 'Summer' },
    { op: 'setText', at: { cover: 'sheet', slot: 'spine' }, markdown: 'Summer' },
    { op: 'setText', at: { cover: 'sheet', slot: 'blurb' }, markdown: 'Six weeks by the water.' },
    { op: 'setTemplate', at: { page: 'opening' }, template: 'title' },
    { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'By the **sea**' },
    { op: 'addSpread', spread: { id: 's1', kind: 'pages' } },
    { op: 'setTemplate', at: { spread: 's1', side: 'left' }, template: 'photo-caption' },
    { op: 'placePhoto', at: { spread: 's1', side: 'left', slot: 'photo' }, asset: 'boat' },
    {
      op: 'setText',
      at: { spread: 's1', side: 'left', slot: 'caption' },
      markdown: 'The quay, *July*',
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
      markdown: 'It rained.\n\nWe did not mind. See [the map](https://example.org/map).',
    },
  ];
  return applyOps(createBook({ title: 'Summer', language: 'en' }), ops);
}

export const imageUrl = (asset: Asset, pixelsWide: number) => `/img/${asset.id}?w=${pixelsWide}`;
