import type { SerializedEditorState } from 'lexical';
import { describe, expect, it } from 'vitest';
import { getChecklistItems, toggleChecklistItem } from './checklist-json.js';

/**
 * These run without an editor and without a DOM: a reader ticks items on the
 * stored JSON alone.
 */

const text = (value: string) => ({ type: 'text', version: 1, text: value });
const item = (checked: boolean | undefined, ...children: object[]) => ({
  type: 'listitem',
  version: 1,
  value: 1,
  checked,
  children,
});
const list = (listType: string, ...children: object[]) => ({
  type: 'list',
  version: 1,
  listType,
  children,
});
const document = (...children: object[]) =>
  ({ root: { type: 'root', version: 1, children } }) as unknown as SerializedEditorState;

const SHOPPING = document(
  { type: 'paragraph', version: 1, children: [text('Shopping')] },
  list(
    'check',
    item(false, text('milk')),
    // Lexical nests a list inside an item of its own.
    item(undefined, list('check', item(true, text('oat')), item(false, text('soy')))),
    item(true, text('bread'), { type: 'linebreak', version: 1 }, text('rye'))
  ),
  list('bullet', item(undefined, text('not a task'))),
  list('number', item(undefined, list('check', item(false, text('inside a numbered list')))))
);

const checked = (json: SerializedEditorState) => getChecklistItems(json).map((it) => it.checked);

describe('getChecklistItems', () => {
  it('lists the items of every checklist in document order', () => {
    expect(getChecklistItems(SHOPPING)).toEqual([
      { index: 0, checked: false, text: 'milk' },
      { index: 1, checked: true, text: 'oat' },
      { index: 2, checked: false, text: 'soy' },
      { index: 3, checked: true, text: 'bread\nrye' },
      { index: 4, checked: false, text: 'inside a numbered list' },
    ]);
  });

  it('finds none in a document without a checklist', () => {
    expect(getChecklistItems(document())).toEqual([]);
    expect(getChecklistItems(document(list('bullet', item(undefined, text('a')))))).toEqual([]);
  });
});

describe('toggleChecklistItem', () => {
  it('ticks and unticks the item with the index', () => {
    expect(checked(toggleChecklistItem(SHOPPING, 0))).toEqual([true, true, false, true, false]);
    expect(checked(toggleChecklistItem(SHOPPING, 1))).toEqual([false, false, false, true, false]);
    expect(checked(toggleChecklistItem(SHOPPING, 2))).toEqual([false, true, true, true, false]);
    expect(checked(toggleChecklistItem(SHOPPING, 3))).toEqual([false, true, false, false, false]);
    expect(checked(toggleChecklistItem(SHOPPING, 4))).toEqual([false, true, false, true, true]);
  });

  it('sets an item when told what to', () => {
    expect(checked(toggleChecklistItem(SHOPPING, 0, false))).toEqual(checked(SHOPPING));
    expect(checked(toggleChecklistItem(SHOPPING, 0, true))[0]).toBe(true);
    expect(checked(toggleChecklistItem(SHOPPING, 1, true))).toEqual(checked(SHOPPING));
  });

  it('leaves the input alone and shares what did not change', () => {
    const before = JSON.stringify(SHOPPING);
    const result = toggleChecklistItem(SHOPPING, 2);

    expect(JSON.stringify(SHOPPING)).toBe(before);
    expect(result).not.toBe(SHOPPING);
    expect(result.root.children[0]).toBe(SHOPPING.root.children[0]);
    expect(result.root.children[1]).not.toBe(SHOPPING.root.children[1]);
    expect(result.root.children[2]).toBe(SHOPPING.root.children[2]);
  });

  it('changes nothing but the tick', () => {
    const result = toggleChecklistItem(toggleChecklistItem(SHOPPING, 2), 2);

    expect(result).toEqual(SHOPPING);
  });

  it('returns the same document when there is no such item', () => {
    expect(toggleChecklistItem(SHOPPING, 5)).toBe(SHOPPING);
    expect(toggleChecklistItem(SHOPPING, -1)).toBe(SHOPPING);
    expect(toggleChecklistItem(document(), 0)).toEqual(document());
  });
});
