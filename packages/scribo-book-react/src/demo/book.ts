import {
  type Asset,
  applyOps,
  type Book,
  type BookOp,
  createBook,
} from '@eventuras/scribo-book-core/book';

const wide = (id: string, alt: string): Asset => ({ id, width: 6000, height: 4000, alt });
const tall = (id: string, alt: string): Asset => ({ id, width: 4000, height: 6000, alt });

/** The demo's book, made with the same operations an editor or an agent would send. */
export function demoBook(): Book {
  const ops: BookOp[] = [
    { op: 'addAsset', asset: wide('sea', 'The sea at dusk, the sun low over the water') },
    { op: 'addAsset', asset: wide('boat', 'A calm morning at the quay') },
    { op: 'addAsset', asset: tall('ida', 'The fjord in the evening, in violet light') },
    { op: 'addAsset', asset: tall('ole', 'Green water under a pale sky') },
    { op: 'addAsset', asset: wide('pier', 'A red sunset seen from the pier') },
    { op: 'addAsset', asset: wide('rain', 'Grey sea on a day of rain') },

    { op: 'setTemplate', at: { cover: 'sheet' }, template: 'cover-wrap-blurb' },
    {
      op: 'placePhoto',
      at: { cover: 'sheet', slot: 'photo' },
      asset: 'sea',
      focus: { x: 0.68, y: 0.5 },
    },
    { op: 'setText', at: { cover: 'sheet', slot: 'title' }, markdown: 'Summer' },
    { op: 'setText', at: { cover: 'sheet', slot: 'spine' }, markdown: 'Summer' },
    {
      op: 'setText',
      at: { cover: 'sheet', slot: 'blurb' },
      markdown: 'Six weeks by the water, and the pictures we took.',
    },

    { op: 'setTemplate', at: { page: 'opening' }, template: 'title' },
    { op: 'setText', at: { page: 'opening', slot: 'title' }, markdown: 'By the sea' },

    { op: 'addSpread', spread: { id: 'quay', kind: 'pages' } },
    { op: 'setTemplate', at: { spread: 'quay', side: 'left' }, template: 'photo-caption' },
    { op: 'placePhoto', at: { spread: 'quay', side: 'left', slot: 'photo' }, asset: 'boat' },
    {
      op: 'setText',
      at: { spread: 'quay', side: 'left', slot: 'caption' },
      markdown: 'The quay, the first morning in *July*.',
    },
    { op: 'setTemplate', at: { spread: 'quay', side: 'right' }, template: 'two-up' },
    { op: 'placePhoto', at: { spread: 'quay', side: 'right', slot: 'a' }, asset: 'ida' },
    { op: 'placePhoto', at: { spread: 'quay', side: 'right', slot: 'b' }, asset: 'ole' },

    {
      op: 'addSpread',
      spread: { id: 'dusk', kind: 'spread', template: 'spread-full', slots: {} },
    },
    { op: 'placePhoto', at: { spread: 'dusk', slot: 'photo' }, asset: 'pier' },

    { op: 'addSpread', spread: { id: 'home', kind: 'pages' } },
    { op: 'setTemplate', at: { spread: 'home', side: 'left' }, template: 'title' },
    { op: 'setText', at: { spread: 'home', side: 'left', slot: 'title' }, markdown: 'Home again' },
    { op: 'setTemplate', at: { spread: 'home', side: 'right' }, template: 'text' },
    {
      op: 'setText',
      at: { spread: 'home', side: 'right', slot: 'heading' },
      markdown: 'The last day',
    },
    {
      op: 'setText',
      at: { spread: 'home', side: 'right', slot: 'body' },
      markdown:
        'It rained on the last day, and we did not mind. We sat on the steps under the eaves with the last of the coffee and watched the sea go from grey to white and back again.\n\nThe boat was pulled up, the house was swept, and the key went back under the **third** stone. On the road south nobody said much. We were already counting the weeks.',
    },

    { op: 'setTemplate', at: { page: 'closing' }, template: 'full-bleed' },
    { op: 'placePhoto', at: { page: 'closing', slot: 'photo' }, asset: 'rain' },
  ];
  return applyOps(createBook({ title: 'Summer', language: 'en' }), ops);
}
