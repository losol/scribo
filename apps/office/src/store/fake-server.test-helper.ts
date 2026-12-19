import type { LinkRefusal, ShareGroup, Sharing } from '../document/sharing';
import { memoryStore, type StoreOptions } from './memory-store';
import type { OfficeDocument } from './office-store';

export interface FakeRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  json: unknown;
  keepalive: boolean;
}

export interface FakeServer {
  fetch: typeof fetch;
  /** Every request that reached it, in order. */
  requests: FakeRequest[];
  /** While true no request gets through: `fetch` rejects, as with no network. */
  down: boolean;
  /** Answers the next request with this instead of its own answer, once. */
  answerNext: { status: number; body?: unknown; text?: string } | null;
  /** Does what the next request asks, and then loses the answer, once. */
  loseNextAnswer: boolean;
  /** Keeps titles as one line with single spaces, as civitas does, whatever was sent. */
  cleansTitles: boolean;
  /** Refuses a request sent with `keepalive`, as a browser without room for it does. */
  refuseKeepalive: boolean;
  /** The groups the reader is in, which they may share with. */
  groups: ShareGroup[];
  /** Documents of another citizen's shared with a group the reader is in: they may read them, never write. */
  others: (OfficeDocument & { owner: string; groups: ShareGroup[] })[];
  /** Why the reader may not make a public link; null: they may. `unavailable` answers a new link 503, and shows no token. */
  linkRefusal: LinkRefusal | null;
  /** Shows no link's token again, as a host does for a link made before it could. */
  hidesTokens: boolean;
  /** Every link token the server has given, in order. */
  tokens: string[];
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

/**
 * A server in memory that answers as civitas' `/api/v1/office` does (its
 * shapes and statuses are in web's `app/features/office/README.md`), as a
 * `fetch` to hand `httpStore`. The documents are kept by a `memoryStore`, so
 * the two agree on what a revision is.
 */
export function fakeServer(base: string, options: StoreOptions = {}): FakeServer {
  const kept = memoryStore(options);
  /** How each of the reader's documents is shared: group ids, and its link's token and when it was made. */
  const shares = new Map<
    string,
    { groups: Set<string>; link: { token: string; createdAt: string } | null }
  >();
  const sharesOf = (id: string) => shares.get(id) ?? { groups: new Set<string>(), link: null };
  const sharingOf = (id: string): Sharing => {
    const { groups, link } = sharesOf(id);
    return {
      groups: server.groups.map((group) => ({ ...group, shared: groups.has(group.id) })),
      link: link
        ? {
            createdAt: link.createdAt,
            token: server.hidesTokens || server.linkRefusal === 'unavailable' ? null : link.token,
          }
        : null,
      mayMakeLink: server.linkRefusal === null,
      ...(server.linkRefusal ? { linkRefusal: server.linkRefusal } : {}),
    };
  };
  const newToken = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const token = Array.from(
      { length: 43 },
      (_, index) => alphabet[(server.tokens.length * 7 + index * 13) % 64]
    ).join('');
    server.tokens.push(token);
    return token;
  };

  async function answer({ method, path, headers, json: sent }: FakeRequest): Promise<Response> {
    const record = { ...(typeof sent === 'object' && sent !== null ? sent : {}) } as Record<
      string,
      unknown
    >;
    if (server.cleansTitles && typeof record.title === 'string')
      record.title = record.title.replace(/\s+/g, ' ').trim();
    if (path === `${base}/docs` && method === 'GET') {
      const documents = (await kept.list()).map((summary) => {
        const { groups, link } = sharesOf(summary.id);
        return {
          ...summary,
          sharing: {
            groups: server.groups.filter((group) => groups.has(group.id)),
            link: link !== null,
          },
        };
      });
      const shared = server.others.map(({ body: _body, ...summary }) => ({
        ...summary,
        access: 'read',
      }));
      return json(200, { documents, shared });
    }
    if (path === `${base}/docs` && method === 'POST') {
      if (headers['content-type'] !== 'application/json')
        return json(415, { error: 'json_required' });
      if (record.schema !== 1) return json(400, { error: 'unsupported_schema' });
      const made = await kept.create(record as never);
      if (!made.ok) return json(500, { error: 'internal' });
      return json(201, { document: made.document }, { etag: `"${made.document.revision}"` });
    }
    if (path === `${base}/export` && method === 'GET') return json(200, await kept.export());
    const match = path.startsWith(`${base}/docs/`)
      ? /^([^/]+)(\/sharing(\/link)?)?$/.exec(path.slice(`${base}/docs/`.length))
      : null;
    if (!match) return json(404, { error: 'not_found' });
    const id = decodeURIComponent(match[1]!);
    const theirs = server.others.find((document) => document.id === id);
    if (theirs) {
      if (match[2]) return json(404, { error: 'not_found' });
      if (method === 'GET') return json(200, { document: { ...theirs, access: 'read' } });
      return json(403, { error: 'read_only' });
    }
    if (match[2]) {
      if (!(await kept.get(id))) return json(404, { error: 'not_found' });
      const now = sharesOf(id);
      if (!match[3] && method === 'GET') return json(200, { sharing: sharingOf(id) });
      if (!match[3] && method === 'PUT') {
        const groupIds = record.groupIds;
        if (
          !Array.isArray(groupIds) ||
          groupIds.some((groupId) => !server.groups.some((group) => group.id === groupId))
        )
          return json(400, { error: 'invalid_groups' });
        shares.set(id, { ...now, groups: new Set(groupIds as string[]) });
        return json(200, { sharing: sharingOf(id) });
      }
      if (match[3] && method === 'POST') {
        if (server.linkRefusal === 'unavailable') return json(503, { error: 'link_unavailable' });
        if (server.linkRefusal) return json(403, { error: 'link_not_allowed' });
        const token = newToken();
        shares.set(id, {
          ...now,
          link: {
            token,
            createdAt: new Date(Date.UTC(2026, 11, 6, 12, server.tokens.length)).toISOString(),
          },
        });
        return json(201, { sharing: sharingOf(id), token });
      }
      if (match[3] && method === 'DELETE') {
        shares.set(id, { ...now, link: null });
        return json(200, { sharing: sharingOf(id) });
      }
      return json(405, { error: 'method_not_allowed' });
    }
    if (method === 'GET') {
      const document = await kept.get(id);
      return document
        ? json(200, { document: { ...document, access: 'own' } })
        : json(404, { error: 'not_found' });
    }
    if (method === 'DELETE') {
      shares.delete(id);
      return (await kept.delete(id))
        ? new Response(null, { status: 204 })
        : json(404, { error: 'not_found' });
    }
    if (method === 'PUT') {
      const revision = /^"?(\d+)"?$/.exec(headers['if-match'] ?? '')?.[1];
      if (!revision) return json(428, { error: 'revision_required' });
      if (record.schema !== 1) return json(400, { error: 'unsupported_schema' });
      const saved = await kept.save(id, record as never, Number(revision));
      if (saved.ok) return json(200, { document: saved.document });
      if (saved.reason === 'conflict')
        return json(409, { error: 'conflict', current: saved.current });
      return json(404, { error: 'not_found' });
    }
    return json(405, { error: 'method_not_allowed' });
  }

  const server: FakeServer = {
    requests: [],
    down: false,
    answerNext: null,
    loseNextAnswer: false,
    refuseKeepalive: false,
    cleansTitles: false,
    groups: [{ id: 'group-1', name: 'Familien Nordmann' }],
    others: [],
    linkRefusal: null,
    hidesTokens: false,
    tokens: [],
    fetch: async (input, init = {}) => {
      if (server.down) throw new TypeError('Failed to fetch');
      if (init.keepalive && server.refuseKeepalive) throw new TypeError('Failed to fetch');
      const request: FakeRequest = {
        method: init.method ?? 'GET',
        path: String(input),
        headers: Object.fromEntries(
          Object.entries((init.headers ?? {}) as Record<string, string>).map(([name, value]) => [
            name.toLowerCase(),
            value,
          ])
        ),
        json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
        keepalive: init.keepalive === true,
      };
      server.requests.push(request);
      if (server.answerNext) {
        const { status, body, text } = server.answerNext;
        server.answerNext = null;
        return text === undefined
          ? json(status, body ?? {})
          : new Response(text, { status, headers: { 'content-type': 'text/html' } });
      }
      const response = await answer(request);
      if (server.loseNextAnswer) {
        server.loseNextAnswer = false;
        throw new TypeError('Failed to fetch');
      }
      return response;
    },
  };
  return server;
}
