import { describe, expect, it } from 'vitest';

import { type HintSource, readHost, readPublicHost } from './host';

/** A page's head, as the few selectors the app asks with see it. */
function page(
  lang: string,
  metas: Record<string, string>,
  links: [string, string][] = []
): HintSource {
  const element = (attributes: Record<string, string>) => ({
    getAttribute: (name: string) => attributes[name] ?? null,
  });
  return {
    documentElement: { lang },
    querySelector(selector) {
      const name = /^meta\[name="([^"]+)"\]$/.exec(selector)?.[1];
      return name !== undefined && name in metas ? element({ content: metas[name] ?? '' }) : null;
    },
    querySelectorAll(selector) {
      if (selector !== 'link[rel="alternate"][hreflang]') return [];
      return links.map(([hreflang, href]) => element({ hreflang, href }));
    },
  };
}

describe('readHost', () => {
  it("is no host without the API hint: the app's own dev server, a preview", () => {
    expect(readHost(page('nb', {}))).toBeNull();
    expect(
      readHost(page('nb', { 'los-office:host': 'Mitt Losvik', 'los-office:home': '/nb' }))
    ).toBeNull();
    expect(readHost(page('nb', { 'los-office:api': '  ' }))).toBeNull();
  });

  it('reads what the host says', () => {
    const host = readHost(
      page(
        'en',
        {
          'los-office:api': '/api/v1/office',
          'los-office:host': 'Mitt Losvik',
          'los-office:home': '/en',
        },
        [
          ['nb', '/nb/loskontoret'],
          ['en', '/en/los-office'],
        ]
      )
    );
    expect(host).toEqual({
      api: '/api/v1/office',
      name: 'Mitt Losvik',
      home: '/en',
      lang: 'en',
      alternates: { nb: '/nb/loskontoret', en: '/en/los-office' },
      publicPage: null,
    });
  });

  it('takes a full address for an API on another host, and names the host by it', () => {
    expect(readHost(page('', { 'los-office:api': 'https://office.example/api' }))).toMatchObject({
      api: 'https://office.example/api',
      name: 'office.example',
      home: null,
      lang: null,
    });
  });

  it('follows only paths on this host and http addresses', () => {
    for (const api of [
      'javascript:alert(1)',
      '//elsewhere.example/api',
      '/\\elsewhere.example',
      'data:text/plain,x',
      'api/v1',
    ]) {
      expect(readHost(page('nb', { 'los-office:api': api })), api).toBeNull();
    }
    const host = readHost(
      page('nb', { 'los-office:api': '/api', 'los-office:home': 'javascript:alert(1)' }, [
        ['en', 'javascript:alert(1)'],
        ['nb', '/nb/loskontoret'],
      ])
    );
    expect(host).toMatchObject({ home: null, alternates: { nb: '/nb/loskontoret' } });
  });
});

describe('the public page hint', () => {
  it('says where a public link opens, a path or an http(s) address only', () => {
    const base = { 'los-office:api': '/api/v1/office' };
    expect(
      readHost(page('nb', { ...base, 'los-office:public-page': '/nb/loskontoret/delt' }))
        ?.publicPage
    ).toBe('/nb/loskontoret/delt');
    expect(
      readHost(page('nb', { ...base, 'los-office:public-page': 'https://kos.example/nb/delt' }))
        ?.publicPage
    ).toBe('https://kos.example/nb/delt');
    for (const bad of ['javascript:alert(1)', '//elsewhere.example/delt', 'delt', '']) {
      expect(
        readHost(page('nb', { ...base, 'los-office:public-page': bad }))?.publicPage,
        bad
      ).toBeNull();
    }
  });
});

describe('readPublicHost', () => {
  const publicPage = (lang: string, metas: Record<string, string>) =>
    page(lang, metas, [
      ['nb', '/nb/loskontoret/delt'],
      ['en', '/en/los-office/shared'],
    ]);

  it('reads the page a public link opens', () => {
    expect(
      readPublicHost(
        publicPage('en', {
          'los-office:public-api': '/api/v1/office/public',
          'los-office:host': 'Mitt Losvik',
          'los-office:home': '/en',
        })
      )
    ).toEqual({
      api: '/api/v1/office/public',
      name: 'Mitt Losvik',
      home: '/en',
      lang: 'en',
      alternates: { nb: '/nb/loskontoret/delt', en: '/en/los-office/shared' },
    });
  });

  it("is no public page on a reader's own, on the app's own server, or with both hints", () => {
    expect(readPublicHost(publicPage('nb', { 'los-office:api': '/api/v1/office' }))).toBeNull();
    expect(readPublicHost(publicPage('nb', {}))).toBeNull();
    const both = {
      'los-office:api': '/api/v1/office',
      'los-office:public-api': '/api/v1/office/public',
    };
    expect(readPublicHost(publicPage('nb', both))).toBeNull();
    expect(readHost(publicPage('nb', both))).toBeNull();
    // And the public page is no host that keeps documents.
    expect(
      readHost(publicPage('nb', { 'los-office:public-api': '/api/v1/office/public' }))
    ).toBeNull();
  });

  it('follows only paths on this host and http addresses', () => {
    for (const api of [
      'javascript:alert(1)',
      '//elsewhere.example/api',
      '/\\elsewhere.example',
      'api/public',
    ]) {
      expect(readPublicHost(publicPage('nb', { 'los-office:public-api': api })), api).toBeNull();
    }
  });
});
