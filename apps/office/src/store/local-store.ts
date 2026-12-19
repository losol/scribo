import { createEnvelope, readEnvelope } from '../document/envelope';
import type { StoreOptions } from './memory-store';
import {
  byLastChanged,
  type OfficeDocument,
  type OfficeStore,
  type SaveResult,
  summaryOf,
} from './office-store';

/** The part of the browser's `Storage` the store uses, so a test can hand it a fake. */
export type KeyValueStorage = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;

/** One key per document: a save rewrites that document and nothing else. */
export const DOCUMENT_KEY_PREFIX = 'loskontoret:doc:';

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The part of the Web Locks API the store uses: one holder per name, the rest wait their turn. */
export interface Locks {
  request<Result>(name: string, callback: () => Result | Promise<Result>): Promise<Result>;
}

/**
 * Locks for one tab only, where the browser has no Web Locks: a queue per
 * name. Saves from this tab then run one at a time; another tab is not held
 * back, and the revision check alone stands between the two.
 */
export function tabLocks(): Locks {
  const queues = new Map<string, Promise<unknown>>();
  return {
    request(name, callback) {
      const turn = (queues.get(name) ?? Promise.resolve()).then(callback);
      const settled = turn.catch(() => {});
      queues.set(name, settled);
      void settled.then(() => {
        if (queues.get(name) === settled) queues.delete(name);
      });
      return turn;
    },
  };
}

/** The browser's Web Locks, which hold across tabs, or the queue of this tab. */
function browserLocks(): Locks {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return tabLocks();
  return {
    request: <Result>(name: string, callback: () => Result | Promise<Result>) =>
      locks.request(name, callback) as Promise<Result>,
  };
}

export interface LocalStoreOptions extends StoreOptions {
  /** What serializes a save or a delete of one document. Default: Web Locks. */
  locks?: Locks;
}

/**
 * A store in the browser's localStorage: the documents live in this browser
 * and nowhere else.
 *
 * Two tabs on the same document meet in the revision check, like two devices
 * would against a server: the second save answers `conflict`. Reading the
 * revision and writing the document are two steps on a storage both tabs
 * share, so a save takes the document's lock (Web Locks, named by its key)
 * around them, and a delete takes it too. Without it two tabs could both
 * pass the check and one edit be lost with no word of it.
 *
 * The lock makes a save asynchronous: one started as the page closes may not
 * be written. The page keeps what was unsaved as a draft instead (see
 * `document/drafts.ts`), and offers it the next time the document is opened.
 */
export function localStore(storage: KeyValueStorage, options: LocalStoreOptions = {}): OfficeStore {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? (() => crypto.randomUUID());
  const locks = options.locks ?? browserLocks();
  const keyOf = (id: string) => `${DOCUMENT_KEY_PREFIX}${id}`;

  function ids(): string[] {
    const found: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key?.startsWith(DOCUMENT_KEY_PREFIX)) found.push(key.slice(DOCUMENT_KEY_PREFIX.length));
    }
    return found;
  }

  function raw(id: string): unknown {
    const text = storage.getItem(keyOf(id));
    if (text === null) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  function read(id: string): OfficeDocument | null {
    const result = readEnvelope(raw(id));
    return result.ok ? { id, ...result.envelope } : null;
  }

  function write(document: OfficeDocument): string | null {
    const { id, ...envelope } = document;
    try {
      storage.setItem(keyOf(id), JSON.stringify(envelope));
      return null;
    } catch (error) {
      // Most often the browser's quota.
      return message(error);
    }
  }

  function all(): OfficeDocument[] {
    return ids()
      .map(read)
      .filter((document) => document !== null);
  }

  return {
    async list() {
      return all().map(summaryOf).sort(byLastChanged);
    },
    async get(id) {
      return read(id);
    },
    async create({ kind, title, body }) {
      const document = { id: newId(), ...createEnvelope(kind, title, body, now()) };
      const failure = write(document);
      return failure === null
        ? { ok: true, document }
        : { ok: false, reason: 'unavailable', message: failure };
    },
    save(id, change, expectedRevision) {
      return locks.request(keyOf(id), (): SaveResult => {
        // A record the app cannot read is never overwritten.
        const current = read(id);
        if (!current) return { ok: false, reason: 'not-found' };
        if (current.revision !== expectedRevision)
          return { ok: false, reason: 'conflict', current };
        const document: OfficeDocument = {
          ...current,
          title: change.title,
          body: change.body,
          revision: current.revision + 1,
          updatedAt: now().toISOString(),
        };
        const failure = write(document);
        return failure === null
          ? { ok: true, document }
          : { ok: false, reason: 'unavailable', message: failure };
      });
    },
    delete(id) {
      return locks.request(keyOf(id), () => {
        if (storage.getItem(keyOf(id)) === null) return false;
        storage.removeItem(keyOf(id));
        return true;
      });
    },
    async export() {
      const documents: OfficeDocument[] = [];
      const unreadable: { id: string; raw: unknown }[] = [];
      for (const id of ids()) {
        const document = read(id);
        if (document) documents.push(document);
        else unreadable.push({ id, raw: raw(id) });
      }
      return {
        format: 'loskontoret-export',
        version: 1,
        exportedAt: now().toISOString(),
        documents: documents.sort(byLastChanged),
        unreadable,
      };
    },
  };
}
