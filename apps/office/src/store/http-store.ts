import { CURRENT_SCHEMA, type DocumentKind, readEnvelope } from '../document/envelope';
import {
  type LinkRefusal,
  type ShareGroup,
  type Sharing,
  type SharingSign,
  tokenOfHash,
} from '../document/sharing';
import { documentTitle } from '../document/title';
import {
  byLastChanged,
  type CreateResult,
  type DocumentChange,
  type DocumentSummary,
  type OfficeDocument,
  type OfficeExport,
  type OfficeStore,
  type SaveResult,
  type SharingResult,
  type SharingStore,
  type StoreLimit,
} from './office-store';

export interface HttpStoreOptions {
  /** Where the API is, without a trailing slash: `/api/v1/office` on the same host, or a full address. */
  baseUrl: string;
  /**
   * What sends the requests. Who the reader is stays in here: a session
   * cookie on the same host needs nothing more than the browser's `fetch`
   * (the default), a bearer token is a `fetch` that adds the header.
   */
  fetch?: typeof fetch;
  /** Milliseconds a request may take before it counts as failed. Default 20 000. */
  timeout?: number;
}

/**
 * The most a browser lets a page send with `keepalive` (64 KiB for all such
 * requests of a page together), with room for the headers and for a second
 * request on its way.
 */
export const KEEPALIVE_BYTES = 48_000;

/** A read that failed. Writes answer `unavailable` instead; a read has no such value to give. */
export class StoreUnreachable extends Error {
  constructor(
    message: string,
    /** The HTTP status, or 0 when no answer came. */
    readonly status: number
  ) {
    super(message);
    this.name = 'StoreUnreachable';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether two JSON values are the same, whatever order their keys come in (a database may reorder them). */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameJson(item, b[index]))
    );
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a).filter((key) => a[key] !== undefined);
  if (keys.length !== Object.keys(b).filter((key) => b[key] !== undefined).length) return false;
  return keys.every((key) => sameJson(a[key], b[key]));
}

/** Groups as the server names them; null for anything else. */
function readGroups(raw: unknown): ShareGroup[] | null {
  if (!Array.isArray(raw)) return null;
  const groups: ShareGroup[] = [];
  for (const group of raw) {
    if (!isRecord(group) || typeof group.id !== 'string' || typeof group.name !== 'string')
      return null;
    groups.push({ id: group.id, name: group.name });
  }
  return groups;
}

/**
 * What says whose a document is, as the server sent it: nothing for the
 * reader's own (and how it is shared, when listed), or `access: "read"` with
 * the owner and the groups for one shared with them. Null for an entry that
 * says it is shared and does not say by whom.
 */
function readAccess(
  raw: Record<string, unknown>
): Pick<OfficeDocument, 'access' | 'owner' | 'groups' | 'sharing'> | null {
  if (raw.access === 'read') {
    const groups = readGroups(raw.groups);
    if (typeof raw.owner !== 'string' || !groups) return null;
    return { access: 'read', owner: raw.owner, groups };
  }
  if (raw.access !== undefined && raw.access !== 'own') return null;
  if (!isRecord(raw.sharing)) return {};
  const groups = readGroups(raw.sharing.groups);
  const sharing: SharingSign = { groups: groups ?? [], link: raw.sharing.link === true };
  return { sharing };
}

/** A document as the server sent it, if the app can read it. */
function readDocument(raw: unknown): OfficeDocument | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '') return null;
  const read = readEnvelope(raw);
  const access = readAccess(raw);
  if (!read.ok || !access) return null;
  const { sharing: _sharing, ...whose } = access;
  return { id: raw.id, ...read.envelope, ...whose };
}

/** A list entry as the server sent it, if it is of a schema the app knows. */
function readSummary(raw: unknown): DocumentSummary | null {
  if (!isRecord(raw)) return null;
  const { id, schema, kind, title, revision, updatedAt } = raw;
  const access = readAccess(raw);
  if (
    typeof id !== 'string' ||
    id === '' ||
    schema !== CURRENT_SCHEMA ||
    (kind !== 'note' && kind !== 'song') ||
    typeof title !== 'string' ||
    typeof revision !== 'number' ||
    !Number.isInteger(revision) ||
    revision < 1 ||
    typeof updatedAt !== 'string' ||
    !access
  ) {
    return null;
  }
  return {
    id,
    schema: CURRENT_SCHEMA,
    kind: kind as DocumentKind,
    title,
    revision,
    updatedAt,
    ...access,
  };
}

const LINK_REFUSALS: readonly LinkRefusal[] = ['under_13', 'unknown', 'barred', 'unavailable'];

/** How a document is shared, as the server sent it; null for anything else. */
function readSharing(raw: unknown): Sharing | null {
  if (!isRecord(raw) || !Array.isArray(raw.groups)) return null;
  const groups: Sharing['groups'] = [];
  for (const group of raw.groups) {
    if (
      !isRecord(group) ||
      typeof group.id !== 'string' ||
      typeof group.name !== 'string' ||
      typeof group.shared !== 'boolean'
    )
      return null;
    groups.push({ id: group.id, name: group.name, shared: group.shared });
  }
  // A token that isn't one is no address to show: the link is there, and can't be shown again.
  const link =
    isRecord(raw.link) && typeof raw.link.createdAt === 'string'
      ? {
          createdAt: raw.link.createdAt,
          token: tokenOfHash(typeof raw.link.token === 'string' ? raw.link.token : ''),
        }
      : null;
  const refusal = LINK_REFUSALS.find((reason) => reason === raw.linkRefusal);
  return {
    groups,
    link,
    mayMakeLink: raw.mayMakeLink === true,
    ...(refusal ? { linkRefusal: refusal } : {}),
  };
}

/** The server's word for why it said no, from `{ "error": "…" }`. */
function errorCode(value: unknown): string {
  return isRecord(value) && typeof value.error === 'string' ? value.error : '';
}

/** The limit a refusal was about, if it was about one: what trying again will not help. */
function limitOf(status: number, code: string): StoreLimit | undefined {
  if (status === 413 || code === 'too_large') return 'size';
  if (code === 'full') return 'count';
  return undefined;
}

/**
 * A store against an HTTP API, as civitas serves at `/api/v1/office`
 * (the README's «The store» has the table):
 *
 *   list    GET    {base}/docs          → { documents: [summary] }
 *   get     GET    {base}/docs/:id      → { document }, 404 → null
 *   create  POST   {base}/docs          { schema, kind, title, body } → 201 { document }
 *   save    PUT    {base}/docs/:id      { schema, title, body }, If-Match: "<revision>"
 *                                       → 200 { document } | 409 { current } | 404
 *   delete  DELETE {base}/docs/:id      → 204, 404 → false
 *   export  GET    {base}/export        → the export
 *
 * and its `sharing`, the owner's alone (404 for anyone else):
 *
 *   get         GET    {base}/docs/:id/sharing       → { sharing } (link: { createdAt, token }), 404 → null
 *   setGroups   PUT    {base}/docs/:id/sharing       { groupIds } → { sharing } | 400 invalid_groups
 *   makeLink    POST   {base}/docs/:id/sharing/link  {} → 201 { sharing, token } | 403 link_not_allowed | 503 link_unavailable
 *   revokeLink  DELETE {base}/docs/:id/sharing/link  → { sharing }
 *
 * A write that got no answer, or a 5xx, is `unavailable`: autosave keeps the
 * change and tries again. A read that fails throws {@link StoreUnreachable}.
 */
export function httpStore(options: HttpStoreOptions): OfficeStore {
  const base = options.baseUrl.replace(/\/+$/, '');
  const send = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const timeout = options.timeout ?? 20_000;
  const docUrl = (id: string) => `${base}/docs/${encodeURIComponent(id)}`;

  /** One request. Resolves to the status and the JSON of the answer, or to status 0 when none came. */
  async function ask(
    method: string,
    url: string,
    request: { json?: unknown; headers?: Record<string, string>; keepalive?: boolean } = {}
  ): Promise<{ status: number; value: unknown; message: string }> {
    const headers: Record<string, string> = { accept: 'application/json', ...request.headers };
    let body: string | undefined;
    if (request.json !== undefined) {
      body = JSON.stringify(request.json);
      headers['content-type'] = 'application/json';
    }
    // A page that is closing does not wait for a save; `keepalive` lets the
    // request outlive it, where it is small enough for the browser to allow.
    const keepalive =
      request.keepalive === true &&
      body !== undefined &&
      new TextEncoder().encode(body).length <= KEEPALIVE_BYTES;
    const attempt = async (alive: boolean) => {
      const response = await send(url, {
        method,
        headers,
        body,
        credentials: 'same-origin',
        cache: 'no-store',
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(timeout)
            : undefined,
        ...(alive ? { keepalive: true } : {}),
      });
      let value: unknown = null;
      if (response.status !== 204) {
        try {
          value = await response.json();
        } catch {
          // Not JSON: an error page from something in between. The status says the rest.
        }
      }
      return { status: response.status, value, message: `${method} ${url}: ${response.status}` };
    };
    try {
      return await attempt(keepalive);
    } catch (error) {
      if (keepalive) {
        // A browser refuses a keepalive request it has no room for. Once more without.
        try {
          return await attempt(false);
        } catch {
          // The same answer as below.
        }
      }
      return {
        status: 0,
        value: null,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async function read(url: string): Promise<{ status: number; value: unknown }> {
    const answer = await ask('GET', url);
    if (answer.status === 200 || answer.status === 404) return answer;
    throw new StoreUnreachable(answer.message, answer.status);
  }

  const unavailable = (answer: { status: number; value: unknown; message: string }) => {
    const limit = limitOf(answer.status, errorCode(answer.value));
    const readOnly = answer.status === 403 && errorCode(answer.value) === 'read_only';
    return {
      ok: false as const,
      reason: 'unavailable' as const,
      message: answer.message,
      ...(limit ? { limit } : {}),
      ...(readOnly ? { readOnly: true as const } : {}),
    };
  };

  const sharingUrl = (id: string) => `${docUrl(id)}/sharing`;
  /** What a change to how a document is shared came to. */
  const sharingResult = (
    answer: { status: number; value: unknown; message: string },
    ok: number[]
  ): SharingResult => {
    const sharing =
      ok.includes(answer.status) && isRecord(answer.value)
        ? readSharing(answer.value.sharing)
        : null;
    if (sharing) return { ok: true, sharing };
    const code = errorCode(answer.value);
    if (answer.status === 404) return { ok: false, reason: 'not-found' };
    if (answer.status === 400 && code === 'invalid_groups')
      return { ok: false, reason: 'invalid-groups' };
    if (answer.status === 403 && code === 'link_not_allowed')
      return { ok: false, reason: 'link-not-allowed' };
    // The host can't make links now: its sharing says so (`linkRefusal: "unavailable"`), as for one not allowed.
    if (answer.status === 503 && code === 'link_unavailable')
      return { ok: false, reason: 'link-not-allowed' };
    return { ok: false, reason: 'unavailable', message: answer.message };
  };

  const sharing: SharingStore = {
    async get(id) {
      const { status, value } = await read(sharingUrl(id));
      if (status === 404) return null;
      const read_ = isRecord(value) ? readSharing(value.sharing) : null;
      if (!read_) throw new StoreUnreachable(`GET ${sharingUrl(id)}: not a sharing`, status);
      return read_;
    },
    async setGroups(id, groupIds) {
      return sharingResult(
        await ask('PUT', sharingUrl(id), { json: { groupIds: [...groupIds] } }),
        [200]
      );
    },
    async makeLink(id) {
      const answer = await ask('POST', `${sharingUrl(id)}/link`, { json: {} });
      const result = sharingResult(answer, [201, 200]);
      if (!result.ok) return result;
      const token =
        isRecord(answer.value) && typeof answer.value.token === 'string'
          ? tokenOfHash(answer.value.token)
          : null;
      return token
        ? { ok: true, sharing: result.sharing, token }
        : { ok: false, reason: 'unavailable', message: `POST ${sharingUrl(id)}/link: no token` };
    },
    async revokeLink(id) {
      return sharingResult(await ask('DELETE', `${sharingUrl(id)}/link`), [200]);
    },
  };

  return {
    sharing,
    async list() {
      const { status, value } = await read(`${base}/docs`);
      const documents =
        status === 200 && isRecord(value) && Array.isArray(value.documents)
          ? value.documents
          : null;
      if (!documents) throw new StoreUnreachable(`GET ${base}/docs: not a list`, status);
      // What others have shared with the reader: only entries that say so. A host without sharing sends none.
      const shared = isRecord(value) && Array.isArray(value.shared) ? value.shared : [];
      const own = documents.flatMap((raw) => {
        const summary = readSummary(raw);
        return summary && summary.access !== 'read' ? [summary] : [];
      });
      const theirs = shared.flatMap((raw) => {
        const summary = readSummary(raw);
        return summary?.access === 'read' ? [summary] : [];
      });
      return [...own, ...theirs].sort(byLastChanged);
    },

    async get(id) {
      const { status, value } = await read(docUrl(id));
      if (status === 404) return null;
      const raw = isRecord(value) ? value.document : null;
      if (isRecord(raw) && typeof raw.id === 'string' && raw.id !== '') {
        const read = readEnvelope(raw);
        const whose = readAccess(raw);
        if (read.ok && whose) {
          const { sharing: _sharing, ...rest } = whose;
          return { id: raw.id, ...read.envelope, ...rest };
        }
        // One written by a newer version is, to this app, not there: never shown, never overwritten.
        if (!read.ok && read.reason === 'newer') return null;
      }
      // A 200 that is not a document (cut short, a proxy's page) says nothing of whether there is
      // one. Null would: the page would take it for deleted and throw away its unsaved draft.
      throw new StoreUnreachable(`GET ${docUrl(id)}: not a document`, status);
    },

    async create({ kind, title, body }): Promise<CreateResult> {
      const answer = await ask('POST', `${base}/docs`, {
        json: { schema: CURRENT_SCHEMA, kind, title: documentTitle(title), body },
      });
      const document =
        answer.status === 201 || answer.status === 200
          ? readDocument(isRecord(answer.value) ? answer.value.document : null)
          : null;
      return document ? { ok: true, document } : unavailable(answer);
    },

    async save(id, change: DocumentChange, expectedRevision): Promise<SaveResult> {
      // As the server keeps it, so that what comes back can be known as what was sent.
      const title = documentTitle(change.title);
      const answer = await ask('PUT', docUrl(id), {
        json: { schema: CURRENT_SCHEMA, title, body: change.body },
        headers: { 'if-match': `"${expectedRevision}"` },
        keepalive: true,
      });
      const { status, value } = answer;
      if (status === 200) {
        const document = readDocument(isRecord(value) ? value.document : null);
        if (document) return { ok: true, document };
      }
      if (status === 404) return { ok: false, reason: 'not-found' };
      if (status === 409) {
        const current = readDocument(isRecord(value) ? value.current : null);
        if (current) {
          // A save can arrive while its answer is lost; the next try then meets
          // its own revision. That is this page's save, not someone else's.
          if (
            current.revision === expectedRevision + 1 &&
            current.title === title &&
            sameJson(current.body, change.body)
          ) {
            return { ok: true, document: current };
          }
          return { ok: false, reason: 'conflict', current };
        }
      }
      return unavailable(answer);
    },

    async delete(id) {
      const answer = await ask('DELETE', docUrl(id));
      if (answer.status === 204 || answer.status === 200) return true;
      if (answer.status === 404) return false;
      throw new StoreUnreachable(answer.message, answer.status);
    },

    async export(): Promise<OfficeExport> {
      const { status, value } = await read(`${base}/export`);
      if (status !== 200 || !isRecord(value) || !Array.isArray(value.documents)) {
        throw new StoreUnreachable(`GET ${base}/export: not an export`, status);
      }
      const documents: OfficeDocument[] = [];
      const unreadable: OfficeExport['unreadable'] = Array.isArray(value.unreadable)
        ? value.unreadable.flatMap((entry) =>
            isRecord(entry) && typeof entry.id === 'string'
              ? [{ id: entry.id, raw: entry.raw }]
              : []
          )
        : [];
      for (const raw of value.documents) {
        const document = readDocument(raw);
        if (document) documents.push(document);
        else
          unreadable.push({ id: isRecord(raw) && typeof raw.id === 'string' ? raw.id : '', raw });
      }
      return {
        format: 'loskontoret-export',
        version: 1,
        exportedAt:
          typeof value.exportedAt === 'string' ? value.exportedAt : new Date().toISOString(),
        documents: documents.sort(byLastChanged),
        unreadable,
      };
    },
  };
}
