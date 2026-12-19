import { describe, expect, it } from 'vitest';

import { DRAFT_KEY_PREFIX, drafts, startFrom } from './drafts';

const body = (text: string) => ({
  root: {
    children: [{ type: 'paragraph', version: 1, text }],
    direction: null,
    format: '' as const,
    indent: 0,
    type: 'root',
    version: 1,
  },
});

function fakeStorage(quota = Number.POSITIVE_INFINITY) {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem(key: string, value: string) {
      if (value.length > quota) throw new Error('full');
      map.set(key, value);
    },
    removeItem: (key: string) => void map.delete(key),
  };
}

const stored = {
  id: 'doc-1',
  schema: 1 as const,
  kind: 'note' as const,
  title: 'Notat',
  body: body('lagret'),
  revision: 3,
  updatedAt: '2026-12-05T10:00:00.000Z',
};

describe('drafts', () => {
  it('keep what was not saved when the page closed, beside the documents', () => {
    const storage = fakeStorage();
    const kept = drafts(storage);
    const draft = { title: 'Notat', body: body('ikke lagret'), revision: 3 };
    expect(kept.write('doc-1', draft)).toBe(true);
    expect([...storage.map.keys()]).toEqual([`${DRAFT_KEY_PREFIX}doc-1`]);
    expect(drafts(storage).read('doc-1')).toEqual(draft);
    kept.clear('doc-1');
    expect(kept.read('doc-1')).toBeNull();
  });

  it('read nothing from what is not a draft, and never throw', () => {
    const storage = fakeStorage();
    const kept = drafts(storage);
    for (const raw of [
      '{not json',
      'null',
      '{"title":"A"}',
      JSON.stringify({
        title: 'A',
        body: { root: { type: 'root', children: [null] } },
        revision: 1,
      }),
    ]) {
      storage.map.set(`${DRAFT_KEY_PREFIX}doc-1`, raw);
      expect(kept.read('doc-1'), raw).toBeNull();
    }
    expect(
      drafts(fakeStorage(10)).write('doc-1', { title: 'A', body: body('a'), revision: 1 })
    ).toBe(false);
    expect(drafts(null).write('doc-1', { title: 'A', body: body('a'), revision: 1 })).toBe(false);
    expect(drafts(null).read('doc-1')).toBeNull();
  });

  it('open a document from its draft, at the revision the draft started from', () => {
    const draft = { title: 'Nytt navn', body: body('ikke lagret'), revision: 3 };
    expect(startFrom(stored, draft)).toEqual({ document: { ...stored, ...draft }, restored: true });
    // The store has moved on: the page still starts from the draft, and its first save is a conflict.
    expect(startFrom({ ...stored, revision: 5 }, draft).document.revision).toBe(3);
  });

  it('drop a draft the store already holds', () => {
    expect(startFrom(stored, null)).toEqual({ document: stored, restored: false });
    // The save at closing went through after all.
    const same = { title: stored.title, body: body('lagret'), revision: 2 };
    expect(startFrom(stored, same)).toEqual({ document: stored, restored: false });
  });
});
