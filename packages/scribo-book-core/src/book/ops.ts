// Operations: every change to a book is a plain object, applied by a pure
// function. An editor's buttons and an agent's tool calls make the same
// objects. `applyOp` refuses what cannot be (a slot that is not there, a photo
// in a text slot); what is allowed but unwise is validation's to say.

import { slotOf, templateIndex } from '../templates/builtin.js';
import type { Template } from '../templates/types.js';
import { allPlaces, assetUse, fillAt, scopeOf } from './places.js';
import type {
  Asset,
  AssetId,
  Book,
  BookFormat,
  Cover,
  PageFill,
  Place,
  Point,
  SlotContent,
  SlotRef,
  Slots,
  Spread,
  SpreadId,
  TemplateId,
  Theme,
} from './types.js';

export type BookOp =
  | { op: 'setTitle'; title: string }
  | { op: 'setLanguage'; language: string | undefined }
  | { op: 'setFormat'; format: BookFormat }
  /** The parts given replace the theme's; `text` styles are merged by name. */
  | { op: 'setTheme'; theme: Partial<Theme> }
  | { op: 'addAsset'; asset: Asset }
  /** Changes what is known of an asset. `undefined` takes a field away. */
  | { op: 'updateAsset'; asset: AssetId; changes: Partial<Omit<Asset, 'id'>> }
  /** Refused while a slot shows the asset. */
  | { op: 'removeAsset'; asset: AssetId }
  /** Puts a spread in before another, or last. */
  | { op: 'addSpread'; spread: Spread; before?: SpreadId }
  | { op: 'removeSpread'; spread: SpreadId }
  /** Moves a spread to before another, or last. */
  | { op: 'moveSpread'; spread: SpreadId; before?: SpreadId }
  /**
   * Sets the template at a place, keeping what its slots can take (see
   * `carrySlots`). A template for a whole spread makes the spread one; one
   * for a side makes it two pages. The same holds for the cover's sheet and panels.
   */
  | { op: 'setTemplate'; at: Place; template: TemplateId }
  /** Empties a place: a blank page, a blank panel. A whole spread becomes two blank pages. */
  | { op: 'clearPlace'; at: Place }
  | { op: 'placePhoto'; at: SlotRef; asset: AssetId; focus?: Point; zoom?: number }
  | { op: 'setText'; at: SlotRef; markdown: string; style?: string }
  | { op: 'clearSlot'; at: SlotRef }
  /**
   * Adds a template to the book's own. Adding one the book already has,
   * slot for slot, changes nothing; another under a taken id is refused.
   */
  | { op: 'addTemplate'; template: Template }
  /** Takes one of the book's own templates away. Refused while a place uses it. */
  | { op: 'removeTemplate'; template: TemplateId };

export type BookOpErrorCode =
  | 'unknown-asset'
  | 'asset-exists'
  | 'asset-in-use'
  | 'unknown-spread'
  | 'spread-exists'
  | 'unknown-template'
  | 'template-exists'
  | 'template-in-use'
  | 'wrong-scope'
  | 'blank-place'
  | 'unknown-slot'
  | 'wrong-kind'
  | 'invalid-value';

/** Why an operation was refused. `index` is its place in the list `applyOps` was given. */
export class BookOpError extends Error {
  readonly code: BookOpErrorCode;
  readonly op: BookOp;
  index?: number;

  constructor(code: BookOpErrorCode, op: BookOp, message: string) {
    super(message);
    this.name = 'BookOpError';
    this.code = code;
    this.op = op;
  }
}

export interface ApplyOptions {
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
}

/** The book after an operation. The book given is not changed. Throws `BookOpError`. */
export function applyOp(book: Book, op: BookOp, options: ApplyOptions = {}): Book {
  const fail = (code: BookOpErrorCode, message: string): never => {
    throw new BookOpError(code, op, message);
  };
  const templates = templateIndex(options.templates, book.templates);

  switch (op.op) {
    case 'setTitle':
      return { ...book, title: op.title };

    case 'setLanguage': {
      const { language: _, ...rest } = book;
      return op.language ? { ...rest, language: op.language } : rest;
    }

    case 'setFormat': {
      const { width, height, bleed, safe, gutter } = op.format;
      if (!(width > 0 && height > 0) || [bleed, safe, gutter].some((n) => !(n >= 0))) {
        fail(
          'invalid-value',
          'A format needs a width and a height above 0, and no negative length.'
        );
      }
      return { ...book, format: { width, height, bleed, safe, gutter } };
    }

    case 'setTheme':
      return {
        ...book,
        theme: {
          ...book.theme,
          ...op.theme,
          fonts: { ...book.theme.fonts, ...op.theme.fonts },
          text: { ...book.theme.text, ...op.theme.text },
        },
      };

    case 'addAsset': {
      const asset = op.asset;
      if (book.assets[asset.id]) fail('asset-exists', `There is already an asset «${asset.id}».`);
      if (!asset.id || !(asset.width > 0 && asset.height > 0)) {
        fail('invalid-value', 'An asset needs an id, and a width and a height in pixels.');
      }
      return { ...book, assets: { ...book.assets, [asset.id]: asset } };
    }

    case 'updateAsset': {
      const asset = book.assets[op.asset] ?? fail('unknown-asset', `No asset «${op.asset}».`);
      const next: Record<string, unknown> = { ...asset, ...op.changes, id: asset.id };
      for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
      const updated = next as unknown as Asset;
      if (!(updated.width > 0 && updated.height > 0)) {
        fail('invalid-value', 'An asset needs a width and a height in pixels.');
      }
      return { ...book, assets: { ...book.assets, [asset.id]: updated } };
    }

    case 'removeAsset': {
      if (!book.assets[op.asset]) fail('unknown-asset', `No asset «${op.asset}».`);
      if (assetUse(book).has(op.asset)) {
        fail(
          'asset-in-use',
          `The asset «${op.asset}» is shown in the book; clear its slots first.`
        );
      }
      const { [op.asset]: _, ...assets } = book.assets;
      return { ...book, assets };
    }

    case 'addSpread': {
      const spread = op.spread;
      if (!spread.id) fail('invalid-value', 'A spread needs an id.');
      if (book.spreads.some((existing) => existing.id === spread.id)) {
        fail('spread-exists', `There is already a spread «${spread.id}».`);
      }
      const places: [Place, PageFill | undefined][] =
        spread.kind === 'spread'
          ? [[{ spread: spread.id }, spread]]
          : [
              [{ spread: spread.id, side: 'left' }, spread.left],
              [{ spread: spread.id, side: 'right' }, spread.right],
            ];
      for (const [place, fill] of places) {
        if (fill) checkFill(book, place, fill, templates, fail);
      }
      return { ...book, spreads: insertBefore(book.spreads, spread, op.before, fail) };
    }

    case 'removeSpread': {
      if (!book.spreads.some((spread) => spread.id === op.spread)) {
        fail('unknown-spread', `No spread «${op.spread}».`);
      }
      return { ...book, spreads: book.spreads.filter((spread) => spread.id !== op.spread) };
    }

    case 'moveSpread': {
      const spread =
        book.spreads.find((candidate) => candidate.id === op.spread) ??
        fail('unknown-spread', `No spread «${op.spread}».`);
      if (op.before === op.spread) return book;
      const rest = book.spreads.filter((candidate) => candidate.id !== op.spread);
      return { ...book, spreads: insertBefore(rest, spread, op.before, fail) };
    }

    case 'setTemplate': {
      const template =
        templates.get(op.template) ?? fail('unknown-template', `No template «${op.template}».`);
      const wanted = scopeOf(op.at);
      if (template.scope !== wanted) {
        fail(
          'wrong-scope',
          `The template «${template.id}» is for a ${template.scope}, and this place takes one for a ${wanted}.`
        );
      }
      const before = contentsAt(book, op.at, templates);
      const fill: PageFill = { template: template.id, slots: carrySlots(before, template) };
      return setFill(book, op.at, fill, fail);
    }

    case 'clearPlace':
      return setFill(book, op.at, undefined, fail);

    case 'placePhoto': {
      if (!book.assets[op.asset]) fail('unknown-asset', `No asset «${op.asset}».`);
      const focus = op.focus;
      if (focus && !(inUnit(focus.x) && inUnit(focus.y))) {
        fail('invalid-value', 'A focus point is two fractions from 0 to 1.');
      }
      if (op.zoom !== undefined && !(op.zoom >= 1)) {
        fail('invalid-value', 'A zoom is 1 or more.');
      }
      const content: SlotContent = {
        kind: 'photo',
        asset: op.asset,
        ...(focus ? { focus: { x: focus.x, y: focus.y } } : {}),
        ...(op.zoom !== undefined && op.zoom !== 1 ? { zoom: op.zoom } : {}),
      };
      return setSlot(book, op.at, 'photo', content, templates, fail);
    }

    case 'setText': {
      const content: SlotContent = {
        kind: 'text',
        markdown: op.markdown,
        ...(op.style ? { style: op.style } : {}),
      };
      return setSlot(book, op.at, 'text', content, templates, fail);
    }

    case 'clearSlot':
      return setSlot(book, op.at, undefined, undefined, templates, fail);

    case 'addTemplate': {
      const template = op.template;
      const problem = templateProblem(template);
      if (problem) fail('invalid-value', problem);
      const existing = templates.get(template.id);
      if (existing) {
        if (JSON.stringify(existing) === JSON.stringify(template)) return book;
        fail('template-exists', `There is already another template «${template.id}».`);
      }
      return { ...book, templates: [...(book.templates ?? []), template] };
    }

    case 'removeTemplate': {
      const own = book.templates ?? [];
      if (!own.some((template) => template.id === op.template)) {
        fail('unknown-template', `The book has no template of its own «${op.template}».`);
      }
      if (allPlaces(book).some((filled) => filled.template === op.template)) {
        fail('template-in-use', `The template «${op.template}» is set in the book.`);
      }
      const left = own.filter((template) => template.id !== op.template);
      const { templates: _, ...rest } = book;
      return left.length > 0 ? { ...rest, templates: left } : rest;
    }
  }
}

/** The book after every operation, in order. If one is refused, none is applied. */
export function applyOps(book: Book, ops: readonly BookOp[], options: ApplyOptions = {}): Book {
  let next = book;
  ops.forEach((op, index) => {
    try {
      next = applyOp(next, op, options);
    } catch (error) {
      if (error instanceof BookOpError) error.index = index;
      throw error;
    }
  });
  return next;
}

/**
 * What a new template keeps of the content that was there. A slot of the same
 * name and kind keeps its content. What is left over then fills the slots
 * still empty, kind by kind, in reading order. A photo that finds no slot is
 * still among the book's assets; a text that finds no slot is dropped.
 */
export function carrySlots(before: readonly CarriedContent[], template: Template): Slots {
  const slots: Slots = {};
  const left = [...before];
  for (const spec of template.slots) {
    const index = left.findIndex(
      (item) => item.name === spec.name && item.content.kind === spec.kind
    );
    if (index >= 0) {
      slots[spec.name] = left[index]!.content;
      left.splice(index, 1);
    }
  }
  for (const spec of template.slots) {
    if (slots[spec.name]) continue;
    const sameRole = left.findIndex(
      (item) =>
        item.content.kind === spec.kind &&
        spec.kind === 'text' &&
        item.role === (spec.role ?? 'body')
    );
    const index =
      sameRole >= 0 ? sameRole : left.findIndex((item) => item.content.kind === spec.kind);
    if (index >= 0) {
      slots[spec.name] = left[index]!.content;
      left.splice(index, 1);
    }
  }
  return slots;
}

/** A slot's content with the name and, for a text, the role it had. */
export interface CarriedContent {
  name: string;
  content: SlotContent;
  role?: string;
}

type Fail = (code: BookOpErrorCode, message: string) => never;

/** What is wrong with a template as data; undefined for one that can be drawn. */
function templateProblem(template: Template): string | undefined {
  if (!template.id) return 'A template needs an id.';
  if (!['page', 'spread', 'cover', 'spine'].includes(template.scope)) {
    return 'A template is for a page, a spread, a cover or a spine.';
  }
  const names = new Set<string>();
  for (const slot of template.slots) {
    if (!slot.name || names.has(slot.name))
      return 'Every slot of a template needs a name of its own.';
    names.add(slot.name);
    if (slot.kind !== 'photo' && slot.kind !== 'text') return 'A slot takes a photo or a text.';
    const { x, y, width, height } = slot.box;
    const inside = [x, y, width, height].every((n) => n >= 0 && n <= 1);
    if (!inside || !(width > 0 && height > 0) || x + width > 1 + 1e-9 || y + height > 1 + 1e-9) {
      return `The slot «${slot.name}» has a box outside its area: a box is fractions from 0 to 1.`;
    }
  }
  return undefined;
}

const inUnit = (n: number) => n >= 0 && n <= 1;

function insertBefore(
  spreads: readonly Spread[],
  spread: Spread,
  before: SpreadId | undefined,
  fail: Fail
) {
  if (before === undefined) return [...spreads, spread];
  const index = spreads.findIndex((candidate) => candidate.id === before);
  if (index < 0) fail('unknown-spread', `No spread «${before}».`);
  return [...spreads.slice(0, index), spread, ...spreads.slice(index)];
}

/** A fill handed in whole (a new spread) must name a template of the right scope and its own slots. */
function checkFill(
  book: Book,
  place: Place,
  fill: PageFill,
  templates: Map<string, Template>,
  fail: Fail
) {
  const template =
    templates.get(fill.template) ?? fail('unknown-template', `No template «${fill.template}».`);
  if (template.scope !== scopeOf(place)) {
    fail('wrong-scope', `The template «${template.id}» is for a ${template.scope}.`);
  }
  for (const [name, content] of Object.entries(fill.slots)) {
    const spec =
      slotOf(template, name) ??
      fail('unknown-slot', `The template «${template.id}» has no slot «${name}».`);
    if (spec.kind !== content.kind) fail('wrong-kind', `The slot «${name}» takes a ${spec.kind}.`);
    if (content.kind === 'photo' && !book.assets[content.asset]) {
      fail('unknown-asset', `No asset «${content.asset}».`);
    }
  }
}

/** The content at a place, in the reading order of its template: both sides of a spread when the place is a whole one, and the other way round. */
function contentsAt(book: Book, place: Place, templates: Map<string, Template>): CarriedContent[] {
  const fills: (PageFill | undefined)[] = [];
  if ('spread' in place) {
    const spread = book.spreads.find((candidate) => candidate.id === place.spread);
    if (spread?.kind === 'spread') fills.push(spread);
    else if (spread && place.side === undefined) fills.push(spread.left, spread.right);
    else if (spread && place.side) fills.push(spread[place.side]);
  } else if ('cover' in place) {
    const cover = book.cover;
    if (cover.kind === 'sheet') fills.push(cover);
    else if (place.cover === 'sheet') fills.push(cover.front, cover.spine, cover.back);
    else fills.push(cover[place.cover]);
  } else {
    fills.push(fillAt(book, place));
  }
  const contents: CarriedContent[] = [];
  for (const fill of fills) {
    if (!fill) continue;
    const template = templates.get(fill.template);
    const names = template ? template.slots.map((spec) => spec.name) : Object.keys(fill.slots);
    for (const name of names) {
      const content = fill.slots[name];
      if (!content) continue;
      const role = template ? (slotOf(template, name)?.role ?? 'body') : undefined;
      contents.push({ name, content, ...(content.kind === 'text' && role ? { role } : {}) });
    }
  }
  return contents;
}

/** The book with a place filled, or blank. */
function setFill(book: Book, place: Place, fill: PageFill | undefined, fail: Fail): Book {
  if ('page' in place) {
    const { [place.page]: _, ...rest } = book;
    return fill ? { ...rest, [place.page]: fill } : rest;
  }
  if ('cover' in place) {
    let cover: Cover;
    if (place.cover === 'sheet') {
      cover = fill ? { kind: 'sheet', ...fill } : { kind: 'panels' };
    } else {
      const panels = book.cover.kind === 'panels' ? book.cover : { kind: 'panels' as const };
      const { [place.cover]: _, ...rest } = panels;
      cover = fill ? { ...rest, [place.cover]: fill } : rest;
    }
    return { ...book, cover };
  }
  const index = book.spreads.findIndex((spread) => spread.id === place.spread);
  if (index < 0) fail('unknown-spread', `No spread «${place.spread}».`);
  const spread = book.spreads[index]!;
  let next: Spread;
  if (place.side === undefined) {
    next = fill ? { id: spread.id, kind: 'spread', ...fill } : { id: spread.id, kind: 'pages' };
  } else {
    const pages = spread.kind === 'pages' ? spread : { id: spread.id, kind: 'pages' as const };
    const { [place.side]: _, ...rest } = pages;
    next = fill ? { ...rest, [place.side]: fill } : rest;
  }
  return { ...book, spreads: book.spreads.map((candidate, i) => (i === index ? next : candidate)) };
}

/** The book with one slot set, or emptied. */
function setSlot(
  book: Book,
  at: SlotRef,
  kind: 'photo' | 'text' | undefined,
  content: SlotContent | undefined,
  templates: Map<string, Template>,
  fail: Fail
): Book {
  const { slot, ...place } = at;
  if ('spread' in place && !book.spreads.some((spread) => spread.id === place.spread)) {
    fail('unknown-spread', `No spread «${place.spread}».`);
  }
  const fill =
    fillAt(book, place as Place) ??
    fail('blank-place', 'There is no template at this place; set one first.');
  const template =
    templates.get(fill.template) ?? fail('unknown-template', `No template «${fill.template}».`);
  const spec =
    slotOf(template, slot) ??
    fail('unknown-slot', `The template «${template.id}» has no slot «${slot}».`);
  if (kind && spec.kind !== kind)
    fail('wrong-kind', `The slot «${slot}» takes a ${spec.kind}, not a ${kind}.`);
  const { [slot]: _, ...rest } = fill.slots;
  const slots = content ? { ...rest, [slot]: content } : rest;
  return setFill(book, place as Place, { template: fill.template, slots }, fail);
}
