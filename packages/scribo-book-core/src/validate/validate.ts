// Validation: what is wrong with a book, or unwise, as codes. The host writes
// the sentences, in its languages. An operation refuses what cannot be; this
// says the rest, and also checks a book that came from somewhere else.

import { allPlaces, assetUse, fillAt, scopeOf } from '../book/places.js';
import { hasMarks } from '../book/text.js';
import { type Book, type Place, pageCount, type SlotRef } from '../book/types.js';
import { layoutBook, type PhotoItem, type PrinterProfile } from '../layout/layout.js';
import { isMeasured, type Typefaces } from '../layout/set-text.js';
import { slotOf, templateIndex } from '../templates/builtin.js';
import type { Template } from '../templates/types.js';

export type IssueCode =
  /** A slot shows an asset the book does not have. */
  | 'missing-asset'
  /** A place names a template that is not there. */
  | 'unknown-template'
  /** A place fills a slot its template does not have. */
  | 'unknown-slot'
  /** A photo in a text slot, or the other way round. */
  | 'wrong-kind'
  /** A template for a spread on a page, and the like. */
  | 'wrong-scope'
  /** A photo has too few pixels for the size it is printed at. `data`: `ppi`, `wanted`. */
  | 'low-resolution'
  /** A photo crosses the fold, and the focus point someone gave it is in the fold. */
  | 'focus-in-gutter'
  /** A photo across the cover, and the focus point someone gave it is on the spine or by a fold. */
  | 'focus-on-spine'
  /** A slot with nothing in it. */
  | 'empty-slot'
  /** A caption whose photos are all missing. */
  | 'caption-without-photo'
  /** Fewer or more pages than the printer takes, or not a multiple it needs. `data`: `pages`, and `min`, `max` or `multipleOf`. */
  | 'page-count'
  /** There is text for the spine and the spine is too thin for it. `data`: `spine`, `wanted`. */
  | 'spine-too-thin'
  /** The cover is to be printed and no printer profile gives the spine's width. */
  | 'spine-unknown'
  /** Text on the front or the back within the safe distance of the spine. */
  | 'text-near-fold'
  /** A text does not fit its slot at its smallest size, and is cut. `data`: `size`. */
  | 'text-overflow'
  /**
   * The theme names a family the core has no widths for and the host gave
   * none, so its lines are measured as another face's. `data`: `family`.
   */
  | 'unmeasured-face'
  /** A text has marks (bold, italic, a link) that a page does not set yet: it is set plain. */
  | 'marks-not-set'
  /** A photo with no `alt`: nobody has said what it shows. */
  | 'missing-alt'
  /** An asset no slot shows. `data`: `asset`. */
  | 'unused-asset'
  /** A photo shown more than once. `data`: `asset`, `times`. */
  | 'repeated-photo';

export interface Issue {
  severity: 'error' | 'warning' | 'info';
  code: IssueCode;
  at?: SlotRef | Place;
  /** Numbers and names for the message. */
  data?: Record<string, number | string>;
}

export interface ValidateOptions {
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** The printer's limits. Without one, a photo wants 300 pixels per inch. */
  printer?: PrinterProfile;
  /** `print` also asks for what only a print needs: a known spine. */
  for?: 'screen' | 'print';
  /** The host's own faces, as the layout is given them. */
  typefaces?: Typefaces;
}

const DEFAULT_PPI = 300;

/** Everything found, errors first, then in reading order. */
export function validateBook(book: Book, options: ValidateOptions = {}): Issue[] {
  const templates = templateIndex(options.templates, book.templates);
  const printer = options.printer;
  const issues: Issue[] = [];
  let structural = false;

  for (const { place, template: id, slots } of allPlaces(book)) {
    const template = templates.get(id);
    if (!template) {
      issues.push({
        severity: 'error',
        code: 'unknown-template',
        at: place,
        data: { template: id },
      });
      structural = true;
      continue;
    }
    if (template.scope !== scopeOf(place)) {
      issues.push({ severity: 'error', code: 'wrong-scope', at: place, data: { template: id } });
      structural = true;
    }
    for (const [name, content] of Object.entries(slots)) {
      const spec = slotOf(template, name);
      const at = { ...place, slot: name } as SlotRef;
      if (!spec) issues.push({ severity: 'error', code: 'unknown-slot', at });
      else if (spec.kind !== content.kind)
        issues.push({ severity: 'error', code: 'wrong-kind', at });
      else if (content.kind === 'photo' && !book.assets[content.asset]) {
        issues.push({
          severity: 'error',
          code: 'missing-asset',
          at,
          data: { asset: content.asset },
        });
      }
    }
    for (const spec of template.slots) {
      const at = { ...place, slot: spec.name } as SlotRef;
      const content = slots[spec.name];
      const filled =
        content?.kind === spec.kind && (content.kind === 'photo' || content.markdown.trim() !== '');
      if (spec.captionOf) {
        const anyPhoto = spec.captionOf.some((name) => slots[name]?.kind === 'photo');
        if (filled && !anyPhoto)
          issues.push({ severity: 'warning', code: 'caption-without-photo', at });
        continue;
      }
      if (!filled) {
        issues.push({
          severity: spec.kind === 'photo' ? 'warning' : 'info',
          code: 'empty-slot',
          at,
        });
      }
    }
  }

  const pages = pageCount(book);
  if (printer) {
    const { min, max, multipleOf } = printer.pages;
    if (pages < min) issues.push({ severity: 'error', code: 'page-count', data: { pages, min } });
    else if (pages > max)
      issues.push({ severity: 'error', code: 'page-count', data: { pages, max } });
    else if (multipleOf > 1 && pages % multipleOf !== 0) {
      issues.push({ severity: 'error', code: 'page-count', data: { pages, multipleOf } });
    }
  } else if (options.for === 'print') {
    issues.push({ severity: 'error', code: 'spine-unknown' });
  }

  // What needs places in millimetres. A wrong scope would lay out nonsense.
  if (!structural) {
    const layout = layoutBook(book, {
      target: 'print',
      ...(options.templates ? { templates: options.templates } : {}),
      ...(printer ? { printer } : {}),
      ...(options.typefaces ? { typefaces: options.typefaces } : {}),
    });
    for (const item of [...layout.cover.items, ...layout.pages.flatMap((page) => page.items)]) {
      if (item.kind !== 'text') continue;
      if (item.overflow) {
        issues.push({
          severity: 'error',
          code: 'text-overflow',
          at: item.at,
          data: { size: item.font.size },
        });
      }
      if (hasMarks(item.markdown)) {
        issues.push({ severity: 'info', code: 'marks-not-set', at: item.at });
      }
    }
    const wanted = printer?.minPpi ?? DEFAULT_PPI;
    const { format } = book;
    const lowSeen = new Set<string>();
    const checkPpi = (item: PhotoItem) => {
      const key = JSON.stringify(item.at);
      if (item.ppi >= wanted || lowSeen.has(key)) return;
      lowSeen.add(key);
      issues.push({
        severity: item.ppi < wanted / 2 ? 'error' : 'warning',
        code: 'low-resolution',
        at: item.at,
        data: { ppi: Math.round(item.ppi), wanted },
      });
    };

    // A focus point nobody set is only the photo's middle, and says nothing of what is there.
    const focusGiven = (item: PhotoItem) => {
      const { slot, ...place } = item.at;
      const content = fillAt(book, place as Place)?.slots[slot];
      return content?.kind === 'photo' && content.focus !== undefined;
    };

    for (const page of layout.pages) {
      for (const item of page.items) {
        if (item.kind !== 'photo') continue;
        checkPpi(item);
        // The fold is the left page's right edge. Each half of a photo across it says the same; ask the left.
        if (item.across && page.side === 'left' && focusGiven(item)) {
          const reach = Math.max(format.safe, format.gutter);
          if (Math.abs(item.focus.x - format.width) < reach) {
            issues.push({ severity: 'warning', code: 'focus-in-gutter', at: item.at });
          }
        }
      }
    }

    const cover = layout.cover;
    const spineStart = cover.spine.x;
    const spineEnd = cover.spine.x + cover.spine.width;
    for (const item of cover.items) {
      if (item.kind === 'photo') {
        checkPpi(item);
        const crosses = item.clip.x < spineStart && item.clip.x + item.clip.width > spineEnd;
        if (
          crosses &&
          focusGiven(item) &&
          item.focus.x > spineStart - format.safe &&
          item.focus.x < spineEnd + format.safe
        ) {
          issues.push({ severity: 'warning', code: 'focus-on-spine', at: item.at });
        }
      } else if (!item.turn) {
        const left = item.box.x;
        const right = item.box.x + item.box.width;
        const nearBack = right > spineStart - format.safe + 1e-6 && left < spineStart;
        const nearFront = left < spineEnd + format.safe - 1e-6 && right > spineEnd;
        if (nearBack || nearFront)
          issues.push({ severity: 'warning', code: 'text-near-fold', at: item.at });
      }
    }
    if (printer && cover.spine.width < printer.minSpineForText) {
      for (const { place, template: id, slots } of allPlaces(book)) {
        if (!('cover' in place)) continue;
        const template = templates.get(id);
        for (const spec of template?.slots ?? []) {
          const onSpine =
            place.cover === 'spine' || (place.cover === 'sheet' && spec.panel === 'spine');
          const content = slots[spec.name];
          if (onSpine && content?.kind === 'text' && content.markdown.trim()) {
            issues.push({
              severity: 'warning',
              code: 'spine-too-thin',
              at: { ...place, slot: spec.name } as SlotRef,
              data: { spine: cover.spine.width, wanted: printer.minSpineForText },
            });
          }
        }
      }
    }
  }

  for (const family of new Set([book.theme.fonts.display, book.theme.fonts.body])) {
    if (!isMeasured(family, options.typefaces)) {
      issues.push({ severity: 'warning', code: 'unmeasured-face', data: { family } });
    }
  }

  const use = assetUse(book);
  for (const asset of Object.values(book.assets)) {
    const times = use.get(asset.id) ?? 0;
    if (times === 0)
      issues.push({ severity: 'info', code: 'unused-asset', data: { asset: asset.id } });
    else {
      if (times > 1)
        issues.push({ severity: 'info', code: 'repeated-photo', data: { asset: asset.id, times } });
      if (asset.alt === undefined)
        issues.push({ severity: 'info', code: 'missing-alt', data: { asset: asset.id } });
    }
  }

  const rank = { error: 0, warning: 1, info: 2 } as const;
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => rank[a.issue.severity] - rank[b.issue.severity] || a.index - b.index)
    .map(({ issue }) => issue);
}
