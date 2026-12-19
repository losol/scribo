import { describe, expect, it } from 'vitest';

import { documentHref, parseRoute } from './route';

describe('routes', () => {
  it('read the list and a document from the hash', () => {
    expect(parseRoute('')).toEqual({ page: 'list' });
    expect(parseRoute('#/')).toEqual({ page: 'list' });
    expect(parseRoute('#/somewhere/else')).toEqual({ page: 'list' });
    expect(parseRoute('#/d/abc-123')).toEqual({ page: 'document', id: 'abc-123', fresh: false });
    expect(parseRoute('#/d/abc-123?new')).toEqual({ page: 'document', id: 'abc-123', fresh: true });
  });

  it('write an address that reads back', () => {
    expect(parseRoute(documentHref('a b/c'))).toEqual({
      page: 'document',
      id: 'a b/c',
      fresh: false,
    });
    expect(parseRoute(documentHref('x', true))).toEqual({ page: 'document', id: 'x', fresh: true });
  });
});
