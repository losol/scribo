// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { applyOps } from '../book/ops.js';
import { printer, sampleBook } from '../testing/sample.js';
import { coverImage, type Item, layoutBook, type PhotoItem } from './layout.js';

const photo = (items: Item[], slot: string) =>
  items.find((item): item is PhotoItem => item.kind === 'photo' && item.at.slot === slot)!;
const right = (box: { x: number; width: number }) => box.x + box.width;
const bottom = (box: { y: number; height: number }) => box.y + box.height;

describe('coverImage', () => {
  const box = { x: 10, y: 20, width: 100, height: 100 };

  it('fills the box, cropping the longer side evenly', () => {
    const { image, ppi } = coverImage(box, { width: 3000, height: 2000 });
    expect(image).toEqual({ x: -15, y: 20, width: 150, height: 100 });
    // 2000 pixels over 100 mm.
    expect(ppi).toBeCloseTo(508, 0);
  });

  it('moves towards the focus point, but never uncovers the box', () => {
    const { image, focus } = coverImage(
      box,
      { width: 3000, height: 2000 },
      { focus: { x: 1, y: 0.5 } }
    );
    expect(right(image)).toBeCloseTo(right(box));
    expect(focus.x).toBeCloseTo(110);
    const middle = coverImage(box, { width: 3000, height: 2000 }, { focus: { x: 0.6, y: 0.5 } });
    // The focus point sits in the middle of the box where the photo allows it.
    expect(middle.focus.x).toBeCloseTo(60);
  });

  it('zooms in round the focus point and lowers the resolution', () => {
    const { image, ppi } = coverImage(box, { width: 3000, height: 2000 }, { zoom: 2 });
    expect(image.width).toBe(300);
    expect(ppi).toBeCloseTo(254, 0);
  });
});

describe('layoutBook', () => {
  const book = sampleBook();
  const print = layoutBook(book, { target: 'print', printer });
  const screen = layoutBook(book, { target: 'screen' });

  it('lays out every page, blank ones too', () => {
    expect(print.pages.map((page) => [page.number, page.side, page.spread])).toEqual([
      [1, 'right', undefined],
      [2, 'left', 's1'],
      [3, 'right', 's1'],
      [4, 'left', 's2'],
      [5, 'right', 's2'],
      [6, 'left', 's3'],
      [7, 'right', 's3'],
      [8, 'left', undefined],
    ]);
    expect(print.pages[6]?.items).toEqual([]);
    expect(print.pages[7]?.items).toEqual([]);
  });

  it('gives a page bleed on its outer edges and none at the fold', () => {
    expect(print.pages[1]?.bleed).toEqual({ x: -3, y: -3, width: 213, height: 216 });
    expect(print.pages[2]?.bleed).toEqual({ x: 0, y: -3, width: 213, height: 216 });
  });

  it('keeps a framed photo inside the margins, further in at the fold', () => {
    const left = photo(print.pages[1]!.items, 'photo');
    // Safe 10 at the outer edge; safe 10 and gutter 5 at the fold, the left page's right edge.
    expect(left.clip.x).toBeCloseTo(10);
    expect(right(left.clip)).toBeCloseTo(195);
    const a = photo(print.pages[2]!.items, 'a');
    const b = photo(print.pages[2]!.items, 'b');
    expect(a.clip.x).toBeCloseTo(15);
    expect(right(b.clip)).toBeCloseTo(200);
    // The theme's gap of 3 between the two.
    expect(b.clip.x - right(a.clip)).toBeCloseTo(3);
  });

  it('ties a caption to its photo as one figure, in reading order', () => {
    const items = print.pages[1]!.items;
    expect(items.map((item) => [item.kind, item.at.slot, item.figure])).toEqual([
      ['photo', 'photo', 's1/left#caption'],
      ['text', 'caption', 's1/left#caption'],
    ]);
    expect(items[1]).toMatchObject({
      role: 'caption',
      style: 'caption',
      markdown: 'The quay, July',
    });
  });

  it('cuts a photo across a spread at the fold, one item a page, both of one photo', () => {
    const left = photo(print.pages[3]!.items, 'photo');
    const rightHalf = photo(print.pages[4]!.items, 'photo');
    expect(left.across).toBe(true);
    expect(left.clip).toEqual({ x: -3, y: -3, width: 213, height: 216 });
    expect(rightHalf.clip).toEqual({ x: 0, y: -3, width: 213, height: 216 });
    // The same photo, seen from each page: the right page's is 210 mm further left.
    expect(rightHalf.image.x).toBeCloseTo(left.image.x - 210);
    expect(rightHalf.image.width).toBeCloseTo(left.image.width);
    // Wide enough for both pages and their bleed.
    expect(left.image.width).toBeCloseTo(426);
  });

  it('clips at the trim on screen and crops the photo the same', () => {
    const onScreen = photo(screen.pages[3]!.items, 'photo');
    const inPrint = photo(print.pages[3]!.items, 'photo');
    expect(onScreen.clip).toEqual({ x: 0, y: 0, width: 210, height: 210 });
    expect(onScreen.image).toEqual(inPrint.image);
  });

  it('lists every slot of a page, filled or not', () => {
    const empty = applyOps(book, [
      { op: 'setTemplate', at: { page: 'closing' }, template: 'photo-caption' },
    ]);
    const page = layoutBook(empty, { target: 'screen' }).pages[7]!;
    expect(page.items).toEqual([]);
    expect(page.slots.map((slot) => [slot.at.slot, slot.kind, slot.empty])).toEqual([
      ['photo', 'photo', true],
      ['caption', 'text', true],
    ]);
  });

  it('puts a text of a spread template on the page its middle is on', () => {
    const withText = applyOps(book, [
      { op: 'setTemplate', at: { spread: 's2' }, template: 'spread-photo-text' },
      { op: 'setText', at: { spread: 's2', slot: 'body' }, markdown: 'Words' },
    ]);
    const layout = layoutBook(withText, { target: 'print', printer });
    expect(layout.pages[3]!.items.map((item) => item.kind)).toEqual(['photo']);
    expect(layout.pages[4]!.items.map((item) => item.kind)).toEqual(['photo', 'text']);
    const text = layout.pages[4]!.items[1]!;
    expect(text.kind === 'text' && text.box.x).toBeGreaterThan(0);
  });
});

describe('the cover', () => {
  const book = sampleBook();

  it('is one sheet of back, spine and front, the spine as wide as the printer says', () => {
    const { cover } = layoutBook(book, { target: 'print', printer });
    // 8 pages at half a millimetre.
    expect(cover.spine).toEqual({ x: 210, y: 0, width: 4, height: 210 });
    expect(cover.back).toEqual({ x: 0, y: 0, width: 210, height: 210 });
    expect(cover.front).toEqual({ x: 214, y: 0, width: 210, height: 210 });
    expect(cover.trim).toEqual({ x: 0, y: 0, width: 424, height: 210 });
    expect(cover.bleed).toEqual({ x: -3, y: -3, width: 430, height: 216 });
    expect(cover.spineKnown).toBe(true);
  });

  it('wraps a photo over the whole sheet without cutting it at the folds', () => {
    const { cover } = layoutBook(book, { target: 'print', printer });
    const photos = cover.items.filter((item) => item.kind === 'photo');
    expect(photos).toHaveLength(1);
    expect(photos[0]?.clip).toEqual(cover.bleed);
  });

  it('keeps a front slot on the front as the spine grows', () => {
    const titleOf = (pages: number) => {
      const thick = { ...printer, spineWidth: () => pages };
      const { cover } = layoutBook(book, { target: 'print', printer: thick });
      const title = cover.items.find((item) => item.kind === 'text' && item.at.slot === 'title')!;
      return title.kind === 'text' ? title.box.x - cover.front.x : Number.NaN;
    };
    expect(titleOf(10)).toBeCloseTo(titleOf(40));
  });

  it("turns the spine's text, and leaves it out where the spine is too thin", () => {
    const thin = layoutBook(book, { target: 'print', printer });
    expect(thin.cover.items.some((item) => item.at.slot === 'spine')).toBe(false);
    const thick = layoutBook(book, {
      target: 'print',
      printer: { ...printer, spineWidth: () => 12 },
    });
    const spine = thick.cover.items.find((item) => item.at.slot === 'spine');
    expect(spine).toMatchObject({
      kind: 'text',
      turn: 90,
      // The safe distance is kept at the head and the foot.
      box: { x: 210, y: 10, width: 12, height: 190 },
    });
  });

  it('guesses a spine on screen where no printer gives one', () => {
    const { cover } = layoutBook(book, { target: 'screen' });
    expect(cover.spineKnown).toBe(false);
    expect(cover.spine.width).toBeGreaterThan(0);
    expect(cover.bleed.width).toBe(cover.trim.width + 6);
  });

  it('lays out panels each from its own template, a bleed stopping at the fold', () => {
    const panels = applyOps(book, [
      { op: 'setTemplate', at: { cover: 'front' }, template: 'full-bleed' },
      { op: 'setTemplate', at: { cover: 'back' }, template: 'photo' },
      { op: 'placePhoto', at: { cover: 'back', slot: 'photo' }, asset: 'boat' },
    ]);
    const { cover } = layoutBook(panels, { target: 'print', printer });
    const front = photo(cover.items, 'photo');
    expect(front.at).toEqual({ cover: 'front', slot: 'photo' });
    expect(front.clip.x).toBeCloseTo(cover.front.x);
    expect(right(front.clip)).toBeCloseTo(right(cover.bleed));
    expect(bottom(front.clip)).toBeCloseTo(bottom(cover.bleed));
    const back = cover.items.find(
      (item) => item.kind === 'photo' && 'cover' in item.at && item.at.cover === 'back'
    )!;
    expect(back.kind === 'photo' && back.clip).toEqual({ x: 10, y: 10, width: 190, height: 190 });
  });
});
