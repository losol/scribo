import { createEnvelope } from '../document/envelope';
import { byLastChanged, type OfficeDocument, type OfficeStore, summaryOf } from './office-store';

export interface StoreOptions {
  /** The clock, for `updatedAt`. */
  now?: () => Date;
  /** Makes the id of a new document. */
  newId?: () => string;
}

/** A store that lives in memory, for tests. Documents are copied in and out. */
export function memoryStore(options: StoreOptions = {}): OfficeStore {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? (() => crypto.randomUUID());
  const documents = new Map<string, OfficeDocument>();
  const copy = (document: OfficeDocument): OfficeDocument => structuredClone(document);

  return {
    async list() {
      return [...documents.values()].map(summaryOf).sort(byLastChanged);
    },
    async get(id) {
      const document = documents.get(id);
      return document ? copy(document) : null;
    },
    async create({ kind, title, body }) {
      const document = {
        id: newId(),
        ...createEnvelope(kind, title, structuredClone(body), now()),
      };
      documents.set(document.id, document);
      return { ok: true, document: copy(document) };
    },
    async save(id, change, expectedRevision) {
      const current = documents.get(id);
      if (!current) return { ok: false, reason: 'not-found' };
      if (current.revision !== expectedRevision) {
        return { ok: false, reason: 'conflict', current: copy(current) };
      }
      const document: OfficeDocument = {
        ...current,
        title: change.title,
        body: structuredClone(change.body),
        revision: current.revision + 1,
        updatedAt: now().toISOString(),
      };
      documents.set(id, document);
      return { ok: true, document: copy(document) };
    },
    async delete(id) {
      return documents.delete(id);
    },
    async export() {
      return {
        format: 'loskontoret-export',
        version: 1,
        exportedAt: now().toISOString(),
        documents: [...documents.values()].map(copy).sort(byLastChanged),
        unreadable: [],
      };
    },
  };
}
