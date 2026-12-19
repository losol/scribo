import { describe, expect, it } from 'vitest';

import { fakeServer } from './fake-server.test-helper';
import { httpStore, KEEPALIVE_BYTES, StoreUnreachable, sameJson } from './http-store';
import {
  DOCUMENT_KEY_PREFIX,
  type KeyValueStorage,
  type Locks,
  localStore,
  tabLocks,
} from './local-store';
import { memoryStore, type StoreOptions } from './memory-store';
import type { OfficeStore } from './office-store';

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

/** A `Storage` over a map, as the browser's behaves. */
function fakeStorage(
  quota = Number.POSITIVE_INFINITY
): KeyValueStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem(key, value) {
      if (value.length > quota)
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      map.set(key, value);
    },
    removeItem: (key) => void map.delete(key),
  };
}

/** A clock that moves one minute for each reading, and ids that count. */
function options(): StoreOptions {
  let minute = 0;
  let id = 0;
  return {
    now: () => new Date(Date.UTC(2026, 11, 4, 10, minute++)),
    newId: () => `doc-${++id}`,
  };
}

const API = '/api/v1/office';

const stores: [string, () => OfficeStore][] = [
  ['memoryStore', () => memoryStore(options())],
  ['localStore', () => localStore(fakeStorage(), options())],
  ['httpStore', () => httpStore({ baseUrl: API, fetch: fakeServer(API, options()).fetch })],
];

describe.each(stores)('%s', (_name, make) => {
  async function create(store: OfficeStore, title: string, kind: 'note' | 'song' = 'note') {
    const result = await store.create({ kind, title, body: body(title) });
    if (!result.ok) throw new Error(result.message);
    return result.document;
  }

  it('creates a document at revision 1 and gets it back', async () => {
    const store = make();
    const made = await create(store, 'Handleliste');
    expect(made).toMatchObject({
      id: 'doc-1',
      schema: 1,
      kind: 'note',
      title: 'Handleliste',
      revision: 1,
    });
    expect(await store.get(made.id)).toEqual(made);
    expect(await store.get('nowhere')).toBeNull();
  });

  it('lists without bodies, newest change first', async () => {
    const store = make();
    const first = await create(store, 'Først');
    const second = await create(store, 'Sist', 'song');
    expect((await store.list()).map((document) => document.title)).toEqual(['Sist', 'Først']);
    expect(Object.keys((await store.list())[0] ?? {})).not.toContain('body');

    // Saving the older one moves it to the top.
    await store.save(first.id, { title: 'Først', body: body('mer') }, first.revision);
    expect((await store.list()).map((document) => document.id)).toEqual([first.id, second.id]);
  });

  it('saves with the expected revision and raises it', async () => {
    const store = make();
    const made = await create(store, 'Plan');
    const saved = await store.save(
      made.id,
      { title: 'Plan for parsellen', body: body('poteter') },
      1
    );
    expect(saved).toMatchObject({
      ok: true,
      document: {
        id: made.id,
        kind: 'note',
        title: 'Plan for parsellen',
        revision: 2,
        body: body('poteter'),
      },
    });
    if (saved.ok) expect(saved.document.updatedAt > made.updatedAt).toBe(true);
    expect((await store.get(made.id))?.revision).toBe(2);
  });

  it('answers a stale revision with a conflict, and writes nothing', async () => {
    const store = make();
    const made = await create(store, 'Sang');
    // Two tabs open the document at revision 1. The first saves.
    await store.save(made.id, { title: 'Sang', body: body('fra den første fana') }, 1);
    // The second still holds revision 1.
    const result = await store.save(
      made.id,
      { title: 'Sang', body: body('fra den andre fana') },
      1
    );
    expect(result).toMatchObject({
      ok: false,
      reason: 'conflict',
      current: { revision: 2, body: body('fra den første fana') },
    });
    expect(await store.get(made.id)).toMatchObject({
      revision: 2,
      body: body('fra den første fana'),
    });

    // With the current revision the second tab's save goes through.
    const again = await store.save(made.id, { title: 'Sang', body: body('fra den andre fana') }, 2);
    expect(again).toMatchObject({ ok: true, document: { revision: 3 } });
  });

  it('answers not-found for a document that is not there', async () => {
    const store = make();
    expect(await store.save('nowhere', { title: 'A', body: body('a') }, 1)).toEqual({
      ok: false,
      reason: 'not-found',
    });
  });

  it('deletes, and says whether there was something to delete', async () => {
    const store = make();
    const made = await create(store, 'Bort');
    expect(await store.delete(made.id)).toBe(true);
    expect(await store.delete(made.id)).toBe(false);
    expect(await store.get(made.id)).toBeNull();
    expect(await store.list()).toEqual([]);
  });

  it('exports every document with its body', async () => {
    const store = make();
    const note = await create(store, 'Notat');
    const song = await create(store, 'Sang', 'song');
    const exported = await store.export();
    expect(exported).toMatchObject({ format: 'loskontoret-export', version: 1, unreadable: [] });
    expect(exported.documents).toEqual([song, note]);
    expect(JSON.parse(JSON.stringify(exported))).toEqual(exported);
  });

  it('does not share a body with its caller', async () => {
    const store = make();
    const mine = body('før');
    const made = await store.create({ kind: 'note', title: 'Kopi', body: mine });
    (mine.root.children[0] as { text: string }).text = 'etter';
    if (made.ok) expect((await store.get(made.document.id))?.body).toEqual(body('før'));
  });
});

describe('localStore', () => {
  it('keeps one key per document, as the envelope without its id', async () => {
    const storage = fakeStorage();
    const store = localStore(storage, options());
    await store.create({ kind: 'note', title: 'A', body: body('a') });
    expect([...storage.map.keys()]).toEqual([`${DOCUMENT_KEY_PREFIX}doc-1`]);
    expect(JSON.parse(storage.map.get(`${DOCUMENT_KEY_PREFIX}doc-1`) ?? '')).toEqual({
      schema: 1,
      kind: 'note',
      title: 'A',
      body: body('a'),
      revision: 1,
      updatedAt: '2026-12-04T10:00:00.000Z',
    });
  });

  it('is the same documents for a second store on the same storage, as after a reload', async () => {
    const storage = fakeStorage();
    const first = localStore(storage, options());
    const made = await first.create({ kind: 'song', title: 'Ferga', body: body('kaia') });
    const second = localStore(storage);
    expect(made.ok && (await second.get(made.document.id))).toEqual(made.ok && made.document);
  });

  it('leaves other keys of the storage alone', async () => {
    const storage = fakeStorage();
    storage.setItem('loskontoret:locale', 'en');
    storage.setItem('something-else', '1');
    const store = localStore(storage, options());
    expect(await store.list()).toEqual([]);
    expect((await store.export()).unreadable).toEqual([]);
  });

  it('answers unavailable when the storage is full, without throwing', async () => {
    const store = localStore(fakeStorage(400), options());
    const small = await store.create({ kind: 'note', title: 'Liten', body: body('a') });
    expect(small.ok).toBe(true);
    const big = await store.create({ kind: 'note', title: 'Stor', body: body('x'.repeat(1000)) });
    expect(big).toMatchObject({ ok: false, reason: 'unavailable' });
    if (small.ok) {
      const saved = await store.save(
        small.document.id,
        { title: 'Liten', body: body('x'.repeat(1000)) },
        1
      );
      expect(saved).toMatchObject({ ok: false, reason: 'unavailable' });
      expect((await store.get(small.document.id))?.revision).toBe(1);
    }
  });

  it('does not list or overwrite what it cannot read, and still exports it', async () => {
    const storage = fakeStorage();
    const store = localStore(storage, options());
    const newer = {
      schema: 2,
      kind: 'note',
      title: 'Fra framtida',
      pages: [],
      revision: 7,
      updatedAt: 'x',
    };
    storage.setItem(`${DOCUMENT_KEY_PREFIX}newer`, JSON.stringify(newer));
    storage.setItem(`${DOCUMENT_KEY_PREFIX}broken`, '{not json');

    expect(await store.list()).toEqual([]);
    expect(await store.get('newer')).toBeNull();
    expect(await store.save('newer', { title: 'A', body: body('a') }, 7)).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(JSON.parse(storage.map.get(`${DOCUMENT_KEY_PREFIX}newer`) ?? '')).toEqual(newer);
    expect((await store.export()).unreadable).toEqual([
      { id: 'newer', raw: newer },
      { id: 'broken', raw: '{not json' },
    ]);
  });
});

/**
 * Locks as two tabs share them: one holder per name, the rest wait in turn.
 * `held` is what is locked now, so a storage can tell whether it is touched
 * under the lock.
 */
function sharedLocks(): Locks & { held: Set<string>; requests: string[] } {
  const held = new Set<string>();
  const requests: string[] = [];
  const inner = tabLocks();
  return {
    held,
    requests,
    request(name, callback) {
      requests.push(name);
      return inner.request(name, async () => {
        held.add(name);
        // Another tab gets its turn to run before the holder carries on.
        await Promise.resolve();
        try {
          return await callback();
        } finally {
          held.delete(name);
        }
      });
    },
  };
}

describe('localStore across tabs', () => {
  /** A storage that notes every touch of a document's key outside that document's lock. */
  function guarded(locks: { held: Set<string> }) {
    const storage = fakeStorage();
    const outside: string[] = [];
    const guard = (what: string, key: string) => {
      if (key.startsWith(DOCUMENT_KEY_PREFIX) && !locks.held.has(key))
        outside.push(`${what} ${key}`);
    };
    const { getItem, setItem, removeItem } = storage;
    storage.getItem = (key) => {
      guard('get', key);
      return getItem(key);
    };
    storage.setItem = (key, value) => {
      guard('set', key);
      setItem(key, value);
    };
    storage.removeItem = (key) => {
      guard('remove', key);
      removeItem(key);
    };
    return { storage, outside };
  }

  it("reads, checks and writes a save under the document's lock", async () => {
    const locks = sharedLocks();
    const { storage, outside } = guarded(locks);
    const store = localStore(storage, { ...options(), locks });
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    outside.length = 0;

    await store.save(made.document.id, { title: 'A', body: body('b') }, 1);
    expect(locks.requests).toEqual([`${DOCUMENT_KEY_PREFIX}doc-1`]);
    expect(outside).toEqual([]);
  });

  it("deletes under the document's lock", async () => {
    const locks = sharedLocks();
    const { storage, outside } = guarded(locks);
    const store = localStore(storage, { ...options(), locks });
    await store.create({ kind: 'note', title: 'A', body: body('a') });
    outside.length = 0;

    expect(await store.delete('doc-1')).toBe(true);
    expect(locks.requests).toEqual([`${DOCUMENT_KEY_PREFIX}doc-1`]);
    expect(outside).toEqual([]);
  });

  it('lets one of two tabs saving at the same moment win, and tells the other', async () => {
    const locks = sharedLocks();
    const storage = fakeStorage();
    const first = localStore(storage, { ...options(), locks });
    const second = localStore(storage, { ...options(), locks });
    const made = await first.create({ kind: 'note', title: 'A', body: body('') });
    if (!made.ok) throw new Error(made.message);
    const id = made.document.id;

    // Both start before either has finished.
    const results = await Promise.all([
      first.save(id, { title: 'A', body: body('fra den første fana') }, 1),
      second.save(id, { title: 'A', body: body('fra den andre fana') }, 1),
      first.save(id, { title: 'A', body: body('og en gang til') }, 1),
    ]);
    expect(results.map((result) => (result.ok ? 'ok' : result.reason))).toEqual([
      'ok',
      'conflict',
      'conflict',
    ]);
    expect(await first.get(id)).toMatchObject({ revision: 2, body: body('fra den første fana') });
  });

  it('serializes within the tab where the browser has no Web Locks', async () => {
    const locks = tabLocks();
    const order: string[] = [];
    const slow = locks.request('a', async () => {
      order.push('first in');
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('first out');
    });
    const next = locks.request('a', () => void order.push('second'));
    const other = locks.request('b', () => void order.push('another name'));
    await Promise.all([slow, next, other]);
    expect(order).toEqual(['first in', 'another name', 'first out', 'second']);
    // A callback that throws does not jam the queue.
    await expect(locks.request('a', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    expect(await locks.request('a', () => 'still works')).toBe('still works');
  });
});

describe('httpStore', () => {
  const make = (base = API) => {
    const server = fakeServer(API, options());
    return { server, store: httpStore({ baseUrl: base, fetch: server.fetch }) };
  };

  it('asks as the table in the README says', async () => {
    const { server, store } = make(`${API}/`);
    const made = await store.create({ kind: 'song', title: 'Ferga går', body: body('kaia') });
    if (!made.ok) throw new Error(made.message);
    await store.save(made.document.id, { title: 'Ferga gikk', body: body('kaia') }, 1);
    await store.get(made.document.id);
    await store.list();
    await store.export();
    await store.delete(made.document.id);

    expect(server.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /api/v1/office/docs',
      'PUT /api/v1/office/docs/doc-1',
      'GET /api/v1/office/docs/doc-1',
      'GET /api/v1/office/docs',
      'GET /api/v1/office/export',
      'DELETE /api/v1/office/docs/doc-1',
    ]);
    const [post, put] = server.requests;
    expect(post?.json).toEqual({ schema: 1, kind: 'song', title: 'Ferga går', body: body('kaia') });
    expect(post?.headers['content-type']).toBe('application/json');
    expect(put?.json).toEqual({ schema: 1, title: 'Ferga gikk', body: body('kaia') });
    expect(put?.headers['if-match']).toBe('"1"');
  });

  it('escapes an id in the address', async () => {
    const { server, store } = make();
    expect(await store.get('../export?x=1')).toBeNull();
    expect(server.requests[0]?.path).toBe('/api/v1/office/docs/..%2Fexport%3Fx%3D1');
  });

  it('sends a save with keepalive, so it may outlive the page, unless it is too large for that', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'Liten', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    await store.save(made.document.id, { title: 'Liten', body: body('b') }, 1);
    await store.save(
      made.document.id,
      { title: 'Stor', body: body('x'.repeat(KEEPALIVE_BYTES)) },
      2
    );
    expect(server.requests.map((request) => request.keepalive)).toEqual([false, true, false]);
  });

  it('tries once more without keepalive when the browser refuses it', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    server.refuseKeepalive = true;
    expect(await store.save(made.document.id, { title: 'A', body: body('b') }, 1)).toMatchObject({
      ok: true,
      document: { revision: 2 },
    });
  });

  it('answers unavailable for a write with no network, and writes when it is back', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    server.down = true;
    expect(await store.save(made.document.id, { title: 'A', body: body('b') }, 1)).toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
    expect(await store.create({ kind: 'note', title: 'B', body: body('b') })).toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
    server.down = false;
    expect(await store.save(made.document.id, { title: 'A', body: body('b') }, 1)).toMatchObject({
      ok: true,
    });
  });

  it.each([500, 502, 503, 401, 403, 428])(
    'answers unavailable for a %i on a save',
    async (status) => {
      const { server, store } = make();
      const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
      if (!made.ok) throw new Error(made.message);
      server.answerNext = { status, text: '<html>Bad gateway</html>' };
      const result = await store.save(made.document.id, { title: 'A', body: body('b') }, 1);
      expect(result).toMatchObject({ ok: false, reason: 'unavailable' });
      expect(result).not.toHaveProperty('limit');
      expect((await store.get(made.document.id))?.revision).toBe(1);
    }
  );

  it('names the limit when the server says the document is too large or there are too many', async () => {
    const { server, store } = make();
    server.answerNext = { status: 413, body: { error: 'too_large' } };
    expect(await store.create({ kind: 'note', title: 'A', body: body('a') })).toMatchObject({
      ok: false,
      reason: 'unavailable',
      limit: 'size',
    });
    server.answerNext = { status: 422, body: { error: 'full' } };
    expect(await store.create({ kind: 'note', title: 'A', body: body('a') })).toMatchObject({
      ok: false,
      reason: 'unavailable',
      limit: 'count',
    });
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    server.answerNext = { status: 413, text: 'Request Entity Too Large' };
    expect(await store.save(made.document.id, { title: 'A', body: body('b') }, 1)).toMatchObject({
      ok: false,
      reason: 'unavailable',
      limit: 'size',
    });
  });

  it('takes its own save for saved when the answer was lost and the next try meets it', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    server.loseNextAnswer = true;
    const change = { title: 'A', body: body('skrevet én gang') };
    // Without keepalive there is no second try inside the store.
    server.refuseKeepalive = false;
    const first = await store.save(made.document.id, change, 1);
    // The store tried again by itself (the keepalive retry) and met its own revision 2.
    expect(first).toMatchObject({
      ok: true,
      document: { revision: 2, body: body('skrevet én gang') },
    });
    expect((await store.get(made.document.id))?.revision).toBe(2);

    // Someone else's save at that revision is still a conflict.
    const other = await store.save(made.document.id, { title: 'A', body: body('noe annet') }, 1);
    expect(other).toMatchObject({ ok: false, reason: 'conflict', current: { revision: 2 } });
  });

  it('rejects a read that got no answer, and one the server failed', async () => {
    const { server, store } = make();
    server.down = true;
    await expect(store.list()).rejects.toBeInstanceOf(StoreUnreachable);
    await expect(store.get('doc-1')).rejects.toMatchObject({ status: 0 });
    await expect(store.export()).rejects.toBeInstanceOf(StoreUnreachable);
    await expect(store.delete('doc-1')).rejects.toBeInstanceOf(StoreUnreachable);
    server.down = false;
    server.answerNext = { status: 401, body: { error: 'unauthenticated' } };
    await expect(store.list()).rejects.toMatchObject({ status: 401 });
    server.answerNext = { status: 200, text: '<html>Not the API</html>' };
    await expect(store.list()).rejects.toBeInstanceOf(StoreUnreachable);
  });

  it('does not list or open a document of a newer schema, and still exports it', async () => {
    const { server, store } = make();
    const newer = {
      id: 'ny',
      schema: 2,
      kind: 'note',
      title: 'Fra framtida',
      pages: [],
      revision: 7,
      updatedAt: '2027-01-01T00:00:00.000Z',
    };
    server.answerNext = { status: 200, body: { documents: [newer, { id: 'x' }, null] } };
    expect(await store.list()).toEqual([]);
    server.answerNext = { status: 200, body: { document: newer } };
    expect(await store.get('ny')).toBeNull();
    server.answerNext = {
      status: 200,
      body: {
        format: 'loskontoret-export',
        version: 1,
        exportedAt: '2027-01-01T00:00:00.000Z',
        documents: [newer],
        unreadable: [],
      },
    };
    expect(await store.export()).toMatchObject({
      documents: [],
      unreadable: [{ id: 'ny', raw: newer }],
    });
  });

  it('rejects a 200 that is cut short or is not a document, so nobody takes the document for deleted', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'A', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    const answers: { status: number; body?: unknown; text?: string }[] = [
      { status: 200, text: '{"document":{"id":"doc-1","schema":1,"kind":"note","title":"A","bo' },
      { status: 200, text: "<html>A proxy's page</html>" },
      { status: 200, body: {} },
      { status: 200, body: { document: null } },
      { status: 200, body: { document: { ...made.document, body: 'not a body' } } },
      { status: 200, body: { document: { ...made.document, id: '' } } },
      { status: 200, body: { document: { ...made.document, schema: '1' } } },
    ];
    for (const answer of answers) {
      server.answerNext = answer;
      await expect(store.get(made.document.id), JSON.stringify(answer)).rejects.toBeInstanceOf(
        StoreUnreachable
      );
    }
    // One of a newer schema is a document, only not one this app reads: that stays null.
    server.answerNext = { status: 200, body: { document: { ...made.document, schema: 2 } } };
    expect(await store.get(made.document.id)).toBeNull();
    expect(await store.get(made.document.id)).toEqual(made.document);
  });

  it('sends a title as the server keeps it, so a save whose answer was lost still meets itself', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: '  Til  kaia\n', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    expect(server.requests[0]?.json).toMatchObject({ title: 'Til kaia' });

    server.cleansTitles = true;
    server.loseNextAnswer = true;
    const saved = await store.save(made.document.id, { title: 'A  B\t', body: body('b') }, 1);
    expect(server.requests[1]?.json).toMatchObject({ title: 'A B' });
    expect(saved).toMatchObject({ ok: true, document: { revision: 2, title: 'A B' } });
  });

  it('compares JSON whatever order the keys come in', () => {
    expect(sameJson({ a: 1, b: [{ c: null, d: 'x' }] }, { b: [{ d: 'x', c: null }], a: 1 })).toBe(
      true
    );
    expect(sameJson({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameJson([1, 2], [2, 1])).toBe(false);
    expect(sameJson({ a: [] }, { a: {} })).toBe(false);
  });
});

describe('httpStore and sharing', () => {
  const make = () => {
    const server = fakeServer(API, options());
    return { server, store: httpStore({ baseUrl: API, fetch: server.fetch }) };
  };
  const karis = {
    id: 'karis-1',
    schema: 1 as const,
    kind: 'song' as const,
    title: 'Fergevisa',
    body: body('Ferga går'),
    revision: 3,
    updatedAt: '2026-12-01T10:00:00.000Z',
    owner: 'Kari',
    groups: [{ id: 'group-1', name: 'Familien Nordmann' }],
  };

  it("lists the reader's own with how each is shared, and what others shared with them", async () => {
    const { server, store } = make();
    server.others.push(karis);
    const made = await store.create({ kind: 'note', title: 'Mitt', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    await store.sharing!.setGroups(made.document.id, ['group-1']);
    const listed = await store.list();
    expect(listed.map((document) => [document.title, document.access ?? 'own'])).toEqual([
      ['Mitt', 'own'],
      ['Fergevisa', 'read'],
    ]);
    expect(listed[0]).toMatchObject({
      sharing: { groups: [{ id: 'group-1', name: 'Familien Nordmann' }], link: false },
    });
    expect(listed[1]).toEqual({
      id: 'karis-1',
      schema: 1,
      kind: 'song',
      title: 'Fergevisa',
      revision: 3,
      updatedAt: '2026-12-01T10:00:00.000Z',
      access: 'read',
      owner: 'Kari',
      groups: karis.groups,
    });
  });

  it("leaves out a shared entry that doesn't say whose it is, and one of the own list that claims to be shared", async () => {
    const { server, store } = make();
    server.answerNext = {
      status: 200,
      body: {
        documents: [
          {
            id: 'x',
            schema: 1,
            kind: 'note',
            title: 'Påstått',
            revision: 1,
            updatedAt: '2026-12-05T10:00:00.000Z',
            access: 'read',
            owner: 'Noen',
            groups: [],
          },
        ],
        shared: [
          {
            id: 'y',
            schema: 1,
            kind: 'note',
            title: 'Uten eier',
            revision: 1,
            updatedAt: '2026-12-05T10:00:00.000Z',
            access: 'read',
            groups: [],
          },
          {
            id: 'z',
            schema: 1,
            kind: 'note',
            title: 'Som egen',
            revision: 1,
            updatedAt: '2026-12-05T10:00:00.000Z',
          },
        ],
      },
    };
    expect(await store.list()).toEqual([]);
  });

  it('opens one shared with the reader as theirs to read, and a save of it is refused as such', async () => {
    const { server, store } = make();
    server.others.push(karis);
    const opened = await store.get('karis-1');
    expect(opened).toMatchObject({
      title: 'Fergevisa',
      access: 'read',
      owner: 'Kari',
      groups: karis.groups,
      body: body('Ferga går'),
    });
    const saved = await store.save('karis-1', { title: 'Endret', body: body('b') }, 3);
    expect(saved).toMatchObject({ ok: false, reason: 'unavailable', readOnly: true });
    // The reader's own is opened as before, with no access said.
    const made = await store.create({ kind: 'note', title: 'Mitt', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    expect(await store.get(made.document.id)).toEqual(made.document);
  });

  it('gets and sets the groups a document is shared with', async () => {
    const { server, store } = make();
    server.groups.push({ id: 'group-2', name: 'Familien Hansen' });
    const made = await store.create({ kind: 'note', title: 'Plan', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    const id = made.document.id;
    expect(await store.sharing!.get(id)).toEqual({
      groups: [
        { id: 'group-1', name: 'Familien Nordmann', shared: false },
        { id: 'group-2', name: 'Familien Hansen', shared: false },
      ],
      link: null,
      mayMakeLink: true,
    });
    const set = await store.sharing!.setGroups(id, ['group-2']);
    expect(set).toMatchObject({
      ok: true,
      sharing: { groups: [{ shared: false }, { shared: true }] },
    });
    expect(server.requests.at(-1)).toMatchObject({
      method: 'PUT',
      path: `${API}/docs/${id}/sharing`,
      json: { groupIds: ['group-2'] },
    });
    expect(await store.sharing!.setGroups(id, ['group-9'])).toEqual({
      ok: false,
      reason: 'invalid-groups',
    });
    expect(await store.sharing!.get('nowhere')).toBeNull();
    expect(await store.sharing!.setGroups('nowhere', [])).toEqual({
      ok: false,
      reason: 'not-found',
    });
    // Another's document is not the reader's to share.
    server.others.push(karis);
    expect(await store.sharing!.get('karis-1')).toBeNull();
  });

  it('makes a link, gives its token in the sharing whenever it is read, replaces it and turns it off', async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'Lenket', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    const id = made.document.id;
    const first = await store.sharing!.makeLink(id);
    if (!first.ok) throw new Error(first.reason);
    expect(first.token).toBe(server.tokens[0]);
    expect(first.sharing.link).toEqual({ createdAt: expect.any(String), token: first.token });
    expect(server.requests.at(-1)).toMatchObject({
      method: 'POST',
      path: `${API}/docs/${id}/sharing/link`,
      json: {},
    });
    // The sharing as read later has it again, for the owner to copy.
    expect((await store.sharing!.get(id))!.link).toEqual({
      createdAt: first.sharing.link!.createdAt,
      token: first.token,
    });
    const second = await store.sharing!.makeLink(id);
    expect(second.ok && second.token).toBe(server.tokens[1]);
    expect(server.tokens[1]).not.toBe(server.tokens[0]);
    expect((await store.sharing!.get(id))!.link).toMatchObject({ token: server.tokens[1] });
    // A list never has it.
    expect(JSON.stringify(await store.list())).not.toContain(server.tokens[1]);
    expect((await store.list())[0]).toMatchObject({ sharing: { link: true } });
    const off = await store.sharing!.revokeLink(id);
    expect(off).toMatchObject({ ok: true, sharing: { link: null } });
    expect(server.requests.at(-1)).toMatchObject({
      method: 'DELETE',
      path: `${API}/docs/${id}/sharing/link`,
    });
  });

  it('answers a refused link as a value, with why from the sharing', async () => {
    const { server, store } = make();
    server.linkRefusal = 'under_13';
    const made = await store.create({ kind: 'note', title: 'Barnets', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    expect(await store.sharing!.get(made.document.id)).toMatchObject({
      mayMakeLink: false,
      linkRefusal: 'under_13',
    });
    expect(await store.sharing!.makeLink(made.document.id)).toEqual({
      ok: false,
      reason: 'link-not-allowed',
    });
    expect(server.tokens).toEqual([]);
  });

  it("reads a link the host can't show again as one with no token, and a host that can't make links as a refusal", async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'Gammel', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    const id = made.document.id;
    await store.sharing!.makeLink(id);
    server.hidesTokens = true;
    expect((await store.sharing!.get(id))!.link).toEqual({
      createdAt: expect.any(String),
      token: null,
    });
    server.hidesTokens = false;
    server.linkRefusal = 'unavailable';
    expect(await store.sharing!.get(id)).toMatchObject({
      link: { token: null },
      mayMakeLink: false,
      linkRefusal: 'unavailable',
    });
    // 503 link_unavailable: not allowed now, and the sharing says why.
    expect(await store.sharing!.makeLink(id)).toEqual({ ok: false, reason: 'link-not-allowed' });
    expect(server.tokens).toHaveLength(1);
    // A token that isn't one is not shown.
    server.answerNext = {
      status: 200,
      body: {
        sharing: {
          groups: [],
          link: { createdAt: '2026-12-06T12:00:00.000Z', token: 'kort' },
          mayMakeLink: true,
        },
      },
    };
    expect((await store.sharing!.get(id))!.link).toEqual({
      createdAt: '2026-12-06T12:00:00.000Z',
      token: null,
    });
  });

  it("is unavailable when the server can't be reached, and a token of the wrong shape is no link", async () => {
    const { server, store } = make();
    const made = await store.create({ kind: 'note', title: 'Nett', body: body('a') });
    if (!made.ok) throw new Error(made.message);
    server.down = true;
    expect(await store.sharing!.setGroups(made.document.id, [])).toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
    expect(await store.sharing!.makeLink(made.document.id)).toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
    await expect(store.sharing!.get(made.document.id)).rejects.toBeInstanceOf(StoreUnreachable);
    server.down = false;
    server.answerNext = {
      status: 201,
      body: {
        sharing: { groups: [], link: { createdAt: '2026-12-06T12:00:00.000Z' }, mayMakeLink: true },
        token: 'kort',
      },
    };
    expect(await store.sharing!.makeLink(made.document.id)).toMatchObject({
      ok: false,
      reason: 'unavailable',
    });
  });
});

describe("the browser's own stores", () => {
  it('offer no sharing', () => {
    expect(memoryStore().sharing).toBeUndefined();
    expect(localStore(fakeStorage()).sharing).toBeUndefined();
  });
});
