import { describe, expect, it } from 'vitest';
import { createBook } from '../book/create.js';
import { applyOps, type BookOp } from '../book/ops.js';
import type { Book } from '../book/types.js';
import { layoutBook } from '../layout/layout.js';
import { validateBook } from '../validate/validate.js';
import { type PlanPhoto, planBook, planOps } from './plan.js';

/** A book with `count` photos, wide and tall by turns, `perDay` a day from 1 July 2026. */
function pile(count: number, perDay = 3): { book: Book; photos: PlanPhoto[] } {
  const ops: BookOp[] = [];
  const photos: PlanPhoto[] = [];
  for (let index = 0; index < count; index += 1) {
    const day = String(1 + Math.floor(index / perDay)).padStart(2, '0');
    const hour = String(9 + (index % perDay)).padStart(2, '0');
    const wide = index % 2 === 0;
    ops.push({
      op: 'addAsset',
      asset: {
        id: `p${index}`,
        width: wide ? 3600 : 2400,
        height: wide ? 2400 : 3600,
        takenAt: `2026-07-${day}T${hour}:00:00`,
      },
    });
    photos.push({ asset: `p${index}` });
  }
  return { book: applyOps(createBook({ title: 'Album', language: 'en' }), ops), photos };
}

const assetsOf = (plan: ReturnType<typeof planBook>) =>
  plan.sections.flatMap((section) =>
    section.pages.flatMap((page) => page.photos.map((photo) => photo.asset))
  );

describe('planBook', () => {
  it('puts every photo on a page once, by month, in the order they were taken', () => {
    const { book, photos } = pile(12);
    const plan = planBook(book, [...photos].reverse());
    expect(plan.sections.map((section) => section.id)).toEqual(['month-2026-07']);
    expect(plan.sections[0]).toMatchObject({ kind: 'month', title: 'July 2026', guessed: true });
    expect(plan.sections[0]?.pages[0]?.heading).toBe('July 2026');
    expect(plan.sections[0]?.pages[1]?.heading).toBeUndefined();
    expect([...assetsOf(plan)].sort()).toEqual(photos.map((photo) => photo.asset).sort());
    expect(plan.pages).toBe(plan.sections[0]?.pages.length);
  });

  it('gives the same plan for the same photos', () => {
    const { book, photos } = pile(30);
    expect(planBook(book, photos)).toEqual(planBook(book, photos));
  });

  it('leaves out a photo with no stars and gives one with five a page of its own', () => {
    const { book, photos } = pile(9);
    photos[2] = { asset: 'p2', stars: 0 };
    photos[4] = { asset: 'p4', stars: 5 };
    const plan = planBook(book, photos);
    expect(plan.leftOut).toEqual(['p2']);
    expect(assetsOf(plan)).not.toContain('p2');
    const own = plan.sections
      .flatMap((section) => section.pages)
      .find((page) => page.photos.some((photo) => photo.asset === 'p4'));
    expect(own?.photos).toHaveLength(1);
  });

  it('packs pages tighter when asked, and aims for a number of pages', () => {
    const { book, photos } = pile(48);
    const airy = planBook(book, photos, { density: 'airy' }).pages;
    const normal = planBook(book, photos).pages;
    const dense = planBook(book, photos, { density: 'dense' }).pages;
    expect(airy).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(dense);
    expect(normal).toBe(12);
    const aimed = planBook(book, photos, { pages: 8 }).pages;
    expect(Math.abs(aimed - 8)).toBeLessThanOrEqual(1);
  });

  it('gives low stars less room: more of them share a page', () => {
    const { book, photos } = pile(24);
    const low = planBook(
      book,
      photos.map((photo) => ({ ...photo, stars: 1 }))
    ).pages;
    const high = planBook(
      book,
      photos.map((photo) => ({ ...photo, stars: 4 }))
    ).pages;
    expect(low).toBeLessThan(high);
  });

  it('keeps wide photos together and tall ones together within a day', () => {
    const { book, photos } = pile(8, 8);
    const plan = planBook(book, photos, { busyDay: 99 });
    const [first, second] = plan.sections[0]?.pages ?? [];
    const shape = (asset: string) => {
      const one = book.assets[asset];
      return one && one.width > one.height ? 'wide' : 'tall';
    };
    expect(new Set(first?.photos.map((photo) => shape(photo.asset)))).toEqual(new Set(['wide']));
    expect(new Set(second?.photos.map((photo) => shape(photo.asset)))).toEqual(new Set(['tall']));
  });

  it('leaves no photo alone at the end of a section', () => {
    const { book, photos } = pile(5);
    const plan = planBook(book, photos);
    expect(plan.sections[0]?.pages.map((page) => page.photos.length)).toEqual([5]);
  });

  it('makes a section of a busy day and the busy days next to it', () => {
    const { book, photos } = pile(21, 7);
    const quiet: PlanPhoto = { asset: 'p0', takenAt: '2026-06-20T10:00:00' };
    const plan = planBook(book, [quiet, ...photos.slice(1)]);
    expect(plan.sections.map((section) => section.id)).toEqual([
      'month-2026-06',
      'days-2026-07-01',
    ]);
    expect(plan.sections[1]).toMatchObject({ kind: 'days', guessed: true });
    expect(plan.sections[1]?.title).toMatch(/^July 1\s*–\s*3, 2026$/);
  });

  it('gathers named days under their name', () => {
    const { book, photos } = pile(12);
    const plan = planBook(book, photos, {
      events: [{ title: 'By the sea', from: '2026-07-02', to: '2026-07-03' }],
    });
    expect(plan.sections.map((section) => [section.id, section.title, section.guessed])).toEqual([
      ['month-2026-07', 'July 2026', true],
      ['event-2026-07-02', 'By the sea', false],
    ]);
    expect(plan.sections[1]?.pages.flatMap((page) => page.photos)).toHaveLength(6);
  });

  it('gathers a theme from the whole year into one section', () => {
    const { book, photos } = pile(12);
    const tagged = photos.map((photo, index) =>
      index % 4 === 1 ? { ...photo, tags: ['Woodwork'] } : photo
    );
    expect(planBook(book, tagged).sections.map((section) => section.kind)).toEqual(['month']);
    const mixed = planBook(book, tagged, { order: 'mixed', gather: ['Woodwork'] });
    expect(mixed.sections.map((section) => section.id)).toEqual(['month-2026-07', 'tag-woodwork']);
    const woodwork = mixed.sections[1]?.pages.flatMap((page) => page.photos) ?? [];
    expect(woodwork.map((photo) => photo.asset)).toEqual(['p1', 'p5', 'p9']);
    const themes = planBook(book, tagged, { order: 'themes' });
    expect(themes.sections.map((section) => section.id)).toEqual(['tag-woodwork', 'month-2026-07']);
  });

  it('puts photos with no date last, in the order given', () => {
    const { book, photos } = pile(3);
    const undated = applyOps(book, [
      { op: 'addAsset', asset: { id: 'x', width: 100, height: 100 } },
      { op: 'addAsset', asset: { id: 'y', width: 100, height: 100 } },
    ]);
    const plan = planBook(undated, [{ asset: 'y' }, ...photos, { asset: 'x' }]);
    const last = plan.sections[plan.sections.length - 1];
    expect(last?.kind).toBe('undated');
    expect(last?.pages[0]?.heading).toBeUndefined();
    expect(last?.pages[0]?.photos.map((photo) => photo.asset)).toEqual(['y', 'x']);
  });

  it('refuses a photo that is not in the book', () => {
    expect(() => planBook(createBook({ title: 'Album' }), [{ asset: 'none' }])).toThrow(RangeError);
  });
});

describe('planOps', () => {
  it('sets the plan in the book: a valid book with every photo placed', () => {
    const { book, photos } = pile(26);
    photos[3] = { asset: 'p3', caption: 'The quay in July.' };
    photos[7] = { asset: 'p7', stars: 5 };
    const plan = planBook(book, photos, { order: 'mixed' });
    const { ops, problems } = planOps(book, plan);
    expect(problems).toEqual([]);
    const made = applyOps(book, ops);
    expect(made.spreads).toHaveLength(Math.ceil(plan.pages / 2));
    expect(made.spreads[0]?.id).toBe('plan-001');
    expect(validateBook(made).filter((issue) => issue.severity === 'error')).toEqual([]);
    const layout = layoutBook(made, { target: 'screen' });
    const heading = layout.pages
      .flatMap((page) => page.items)
      .find((item) => item.kind === 'text' && item.role === 'heading');
    expect(heading?.kind === 'text' && heading.box.y).toBeLessThan(book.format.height / 4);
    const placed = layout.pages
      .flatMap((page) => page.items)
      .filter((item) => item.kind === 'photo')
      .map((item) => (item.kind === 'photo' ? item.asset : ''));
    expect([...placed].sort()).toEqual(photos.map((photo) => photo.asset).sort());
  });

  it('shows a whole photo uncropped', () => {
    const { book, photos } = pile(3);
    photos[1] = { asset: 'p1', whole: true };
    const { ops } = planOps(book, planBook(book, photos));
    const made = applyOps(book, ops);
    const item = layoutBook(made, { target: 'screen' })
      .pages.flatMap((page) => page.items)
      .find((one) => one.kind === 'photo' && one.asset === 'p1');
    if (item?.kind !== 'photo') throw new Error('The photo is not placed.');
    const shape = item.clip.width / item.clip.height;
    expect(shape).toBeGreaterThan((2400 / 3600) * 0.97);
    expect(shape).toBeLessThan((2400 / 3600) * 1.03);
  });
});
