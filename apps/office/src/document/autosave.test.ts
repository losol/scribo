import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { httpStore, memoryStore, type OfficeStore } from '../store';
import { fakeServer } from '../store/fake-server.test-helper';
import { Autosave, type AutosaveState } from './autosave';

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

async function setup(store: OfficeStore = memoryStore()) {
  const made = await store.create({ kind: 'note', title: 'Notat', body: body('') });
  if (!made.ok) throw new Error(made.message);
  const states: AutosaveState[] = [];
  const autosave = new Autosave(store, made.document.id, made.document, {
    delay: 500,
    onState: (state) => states.push(state),
  });
  return { store, id: made.document.id, autosave, states };
}

describe('autosave', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('saves once after the debounce, however many changes came', async () => {
    const { store, id, autosave, states } = await setup();
    const save = vi.spyOn(store, 'save');
    autosave.change({ title: 'Notat', body: body('k') });
    autosave.change({ title: 'Notat', body: body('ka') });
    await vi.advanceTimersByTimeAsync(499);
    expect(save).not.toHaveBeenCalled();
    autosave.change({ title: 'Notat', body: body('kaffe') });
    await vi.advanceTimersByTimeAsync(500);

    expect(save).toHaveBeenCalledTimes(1);
    expect(await store.get(id)).toMatchObject({ revision: 2, body: body('kaffe') });
    expect(states.map((state) => state.status)).toEqual(['saving', 'saving', 'saving', 'saved']);
    expect(states.at(-1)?.revision).toBe(2);
  });

  it('saves at once when flushed, and carries the revision forward', async () => {
    const { store, id, autosave } = await setup();
    autosave.change({ title: 'Notat', body: body('en') });
    await autosave.flush();
    autosave.change({ title: 'Nytt navn', body: body('to') });
    await autosave.flush();
    expect(await store.get(id)).toMatchObject({
      revision: 3,
      title: 'Nytt navn',
      body: body('to'),
    });
  });

  it('stops at a conflict and hands over what the store holds', async () => {
    const { store, id, autosave, states } = await setup();
    // Another tab saves first.
    await store.save(id, { title: 'Notat', body: body('fra en annen fane') }, 1);
    autosave.change({ title: 'Notat', body: body('herfra') });
    await autosave.flush();

    const last = states.at(-1);
    expect(last).toMatchObject({ status: 'conflict', revision: 1, current: { revision: 2 } });
    // Nothing more is written, whatever is typed.
    autosave.change({ title: 'Notat', body: body('mer herfra') });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await store.get(id)).toMatchObject({ revision: 2, body: body('fra en annen fane') });
  });

  it('keeps the change when the store cannot write, and tries again', async () => {
    const { store, id, autosave, states } = await setup();
    const save = vi.spyOn(store, 'save');
    save.mockResolvedValueOnce({ ok: false, reason: 'unavailable', message: 'full' });
    autosave.change({ title: 'Notat', body: body('viktig') });
    await autosave.flush();
    expect(states.at(-1)).toMatchObject({ status: 'error', reason: 'unavailable' });

    await autosave.flush();
    expect(states.at(-1)).toMatchObject({ status: 'saved', revision: 2 });
    expect(await store.get(id)).toMatchObject({ body: body('viktig') });
  });

  it('passes on the limit a store named, so the page can say what is wrong', async () => {
    const { store, autosave, states } = await setup();
    vi.spyOn(store, 'save').mockResolvedValueOnce({
      ok: false,
      reason: 'unavailable',
      message: '413',
      limit: 'size',
    });
    autosave.change({ title: 'Notat', body: body('altfor mye') });
    await autosave.flush();
    expect(states.at(-1)).toMatchObject({ status: 'error', reason: 'unavailable', limit: 'size' });
  });

  it('keeps a change through a server that is away, and saves it once when it is back', async () => {
    const server = fakeServer('/api', {});
    const { store, id, autosave, states } = await setup(
      httpStore({ baseUrl: '/api', fetch: server.fetch })
    );
    server.down = true;
    autosave.change({ title: 'Notat', body: body('skrevet uten nett') });
    expect(await autosave.flush()).toBe(false);
    expect(states.at(-1)).toMatchObject({ status: 'error', reason: 'unavailable', revision: 1 });
    expect(autosave.unsaved()).toMatchObject({ revision: 1, body: body('skrevet uten nett') });

    server.down = false;
    expect(await autosave.flush()).toBe(true);
    expect(await store.get(id)).toMatchObject({ revision: 2, body: body('skrevet uten nett') });
    expect(autosave.unsaved()).toBeNull();
  });

  it('writes nothing after it is disposed', async () => {
    const { store, id, autosave } = await setup();
    autosave.change({ title: 'Notat', body: body('for sent') });
    autosave.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect((await store.get(id))?.revision).toBe(1);
  });

  it('says after a flush whether everything is saved', async () => {
    const { store, id, autosave } = await setup();
    expect(await autosave.flush()).toBe(true);
    autosave.change({ title: 'Notat', body: body('en') });
    expect(await autosave.flush()).toBe(true);

    const save = vi.spyOn(store, 'save');
    save.mockResolvedValueOnce({ ok: false, reason: 'unavailable', message: 'full' });
    autosave.change({ title: 'Notat', body: body('to') });
    expect(await autosave.flush()).toBe(false);
    expect(await autosave.flush()).toBe(true);

    await store.save(id, { title: 'Notat', body: body('fra en annen fane') }, 3);
    autosave.change({ title: 'Notat', body: body('tre') });
    expect(await autosave.flush()).toBe(false);
    // A conflict stays a conflict until the page has chosen.
    expect(await autosave.flush()).toBe(false);
  });

  it('knows what is not saved yet, and from which revision', async () => {
    const { store, id, autosave } = await setup();
    expect(autosave.unsaved()).toBeNull();
    const typed = { title: 'Notat', body: body('ikke lagret ennå') };
    autosave.change(typed);
    expect(autosave.unsaved()).toEqual({ ...typed, revision: 1 });
    await autosave.flush();
    expect(autosave.unsaved()).toBeNull();

    // After a conflict the page's text is still what is not saved.
    await store.save(id, { title: 'Notat', body: body('fra en annen fane') }, 2);
    const mine = { title: 'Notat', body: body('min') };
    autosave.change(mine);
    await autosave.flush();
    expect(autosave.unsaved()).toEqual({ ...mine, revision: 2 });
  });
});
