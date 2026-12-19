import { describe, expect, it } from 'vitest';

import {
  CURRENT_SCHEMA,
  createEnvelope,
  MIGRATIONS,
  type Migration,
  readEnvelope,
} from './envelope';

const body = {
  root: { children: [], direction: null, format: '' as const, indent: 0, type: 'root', version: 1 },
};

const withChildren = (children: unknown[]) => ({
  ...createEnvelope('note', 'A', body),
  body: { root: { ...body.root, children } },
});

describe('the document envelope', () => {
  it('is made at revision 1 with the current schema', () => {
    const envelope = createEnvelope('note', 'Handleliste', body, new Date('2026-12-04T10:00:00Z'));
    expect(envelope).toEqual({
      schema: 1,
      kind: 'note',
      title: 'Handleliste',
      body,
      revision: 1,
      updatedAt: '2026-12-04T10:00:00.000Z',
    });
  });

  it('reads back what it made, through JSON', () => {
    const envelope = createEnvelope('song', 'Ferga', body);
    expect(readEnvelope(JSON.parse(JSON.stringify(envelope)))).toEqual({ ok: true, envelope });
  });

  it('has no migrations while schema 1 is the only one', () => {
    expect(CURRENT_SCHEMA).toBe(1);
    expect(Object.keys(MIGRATIONS)).toEqual([]);
  });

  it('migrates an older schema step by step', () => {
    // A stub of two future steps: schema 1 called the title `name`, schema 2 had no kind.
    const migrations: Record<number, Migration> = {
      1: ({ name, ...rest }) => ({ ...rest, title: name }),
      2: (older) => ({ ...older, kind: 'note' }),
    };
    const old = {
      schema: 1,
      name: 'Gammelt',
      body,
      revision: 4,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    expect(readEnvelope(old, migrations, 3)).toEqual({
      ok: true,
      envelope: {
        schema: CURRENT_SCHEMA,
        kind: 'note',
        title: 'Gammelt',
        body,
        revision: 4,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });
  });

  it('says invalid when a step is missing', () => {
    expect(readEnvelope({ ...createEnvelope('note', 'A', body), schema: 0 })).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('leaves a document from a newer app alone', () => {
    expect(readEnvelope({ ...createEnvelope('note', 'A', body), schema: 2 })).toEqual({
      ok: false,
      reason: 'newer',
      schema: 2,
    });
  });

  it.each([
    ['nothing', undefined],
    ['text', '{}'],
    ['no schema', { kind: 'note', title: 'A', body, revision: 1, updatedAt: 'x' }],
    ['an unknown kind', { ...createEnvelope('note', 'A', body), kind: 'sheet' }],
    ['a body that is not Lexical JSON', { ...createEnvelope('note', 'A', body), body: {} }],
    ['a revision below 1', { ...createEnvelope('note', 'A', body), revision: 0 }],
    ['a null where a node should be', withChildren([null])],
    ['a node without a type', withChildren([{ children: [] }])],
    ['a node whose type is not text', withChildren([{ type: 7 }])],
    ['children that are not a list', withChildren([{ type: 'paragraph', children: 'abc' }])],
    [
      'a broken node deep in the tree',
      withChildren([{ type: 'list', children: [{ type: 'listitem', children: [null] }] }]),
    ],
    [
      'a root that is not a root',
      { ...createEnvelope('note', 'A', body), body: { root: { type: 'paragraph', children: [] } } },
    ],
  ])('says invalid for %s', (_name, raw) => {
    expect(readEnvelope(raw)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reads a tree of well-formed nodes, however deep', () => {
    const tree = withChildren([
      {
        type: 'list',
        version: 1,
        children: [{ type: 'listitem', version: 1, children: [{ type: 'text', text: 'a' }] }],
      },
      { type: 'song', version: 1, title: 'x', meta: {}, children: [] },
    ]);
    expect(readEnvelope(JSON.parse(JSON.stringify(tree)))).toMatchObject({ ok: true });
  });
});
