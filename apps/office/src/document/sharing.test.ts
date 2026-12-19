import { describe, expect, it } from 'vitest';

import { publicLinkOf, readPublicAnswer, tokenOfHash } from './sharing';

const TOKEN = 'q3Ug5-JzW0v_ZpB8kXyT2mN4rL6sD1fHcE9aVuIoP7w';

describe('tokenOfHash', () => {
  it('takes the token from the hash', () => {
    expect(TOKEN).toHaveLength(43);
    expect(tokenOfHash(`#${TOKEN}`)).toBe(TOKEN);
    expect(tokenOfHash(TOKEN)).toBe(TOKEN);
  });

  it('is null for no hash, or one that is no token', () => {
    for (const hash of [
      '',
      '#',
      '#/',
      '#/d/1',
      `#${TOKEN.slice(1)}`,
      `#${TOKEN}A`,
      `#${TOKEN.slice(0, 42)}=`,
      `#${TOKEN.slice(0, 42)}+`,
      `#${TOKEN.slice(0, 42)}/`,
    ]) {
      expect(tokenOfHash(hash), hash).toBeNull();
    }
  });
});

describe('publicLinkOf', () => {
  it("puts the token in the fragment of the host's public page", () => {
    expect(publicLinkOf('https://kos.losvikkommune.no', '/nb/loskontoret/delt', TOKEN)).toBe(
      `https://kos.losvikkommune.no/nb/loskontoret/delt#${TOKEN}`
    );
    expect(publicLinkOf('http://localhost:5173', '/en/los-office/shared', TOKEN)).toBe(
      `http://localhost:5173/en/los-office/shared#${TOKEN}`
    );
    expect(publicLinkOf('https://a.example', 'https://b.example/shared?x=1#old', TOKEN)).toBe(
      `https://b.example/shared#${TOKEN}`
    );
  });

  it('is null for a page that is not a path or an http(s) address, or a token that is not one', () => {
    for (const page of [
      'javascript:alert(1)',
      '//elsewhere.example/x',
      '/\\elsewhere.example',
      'shared',
      'data:text/html,x',
    ]) {
      expect(publicLinkOf('https://kos.losvikkommune.no', page, TOKEN), page).toBeNull();
    }
    expect(publicLinkOf('https://kos.losvikkommune.no', '/nb/loskontoret/delt', 'kort')).toBeNull();
  });
});

describe('readPublicAnswer', () => {
  const body = {
    root: {
      type: 'root',
      children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Ferga går klokka ni' }] }],
    },
  };
  const document = {
    schema: 1,
    kind: 'note',
    title: 'Fergevisa',
    body,
    revision: 2,
    updatedAt: '2026-12-06T10:00:00.000Z',
  };
  const answer = (status: number, json: () => Promise<unknown>) => ({
    status,
    ok: status >= 200 && status < 300,
    json,
  });

  it('shows the document the link opens', async () => {
    expect(await readPublicAnswer(answer(200, async () => ({ document })))).toEqual({
      status: 'ready',
      document,
    });
  });

  it('says a link is broken on 404, whatever was wrong', async () => {
    expect(await readPublicAnswer(answer(404, async () => ({ error: 'not_found' })))).toEqual({
      status: 'broken',
    });
  });

  it('cannot show a document of a newer schema, or one that is no document', async () => {
    for (const raw of [
      { document: { ...document, schema: 2 } },
      { document: { ...document, body: 'x' } },
      {},
      null,
      [],
    ]) {
      expect(await readPublicAnswer(answer(200, async () => raw)), JSON.stringify(raw)).toEqual({
        status: 'unreadable',
      });
    }
  });

  it('calls a failing host unreachable, so trying again may help', async () => {
    expect(await readPublicAnswer(answer(500, async () => ({ error: 'server' })))).toEqual({
      status: 'unreachable',
    });
    expect(await readPublicAnswer(answer(502, async () => '<html>'))).toEqual({
      status: 'unreachable',
    });
    expect(
      await readPublicAnswer(
        answer(200, async () => {
          throw new SyntaxError('Unexpected token <');
        })
      )
    ).toEqual({ status: 'unreachable' });
  });
});
