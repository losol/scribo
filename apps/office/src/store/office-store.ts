import type { SerializedEditorState } from 'lexical';

import type { DocumentEnvelope, DocumentKind } from '../document/envelope';
import type { ShareGroup, Sharing, SharingSign } from '../document/sharing';

/**
 * A document as a store hands it out: its envelope and the store's id for it.
 * One someone else has shared with the reader says so (`access: "read"`),
 * with whose it is and through which groups; it is theirs to read, not to
 * change. Without `access` it is the reader's own.
 */
export interface OfficeDocument extends DocumentEnvelope {
  id: string;
  access?: 'own' | 'read';
  /** For a shared one: the owner's name, as the host shows it. */
  owner?: string;
  /** For a shared one: the groups it is shared with that the reader is in. */
  groups?: ShareGroup[];
  /** For one's own, as listed by a store that can share: how it is shared. */
  sharing?: SharingSign;
}

/** A document without its body, for a list. */
export type DocumentSummary = Omit<OfficeDocument, 'body'>;

export interface NewDocument {
  kind: DocumentKind;
  title: string;
  body: SerializedEditorState;
}

/** What a save may change. The kind of a document never changes. */
export interface DocumentChange {
  title: string;
  body: SerializedEditorState;
}

/**
 * A limit of the store that a write ran into: the document is too large, or
 * there are as many documents as the store takes. Trying again does not help.
 */
export type StoreLimit = 'size' | 'count';

export type SaveResult =
  | { ok: true; document: OfficeDocument }
  /**
   * The document was saved by someone else since `expectedRevision`. Nothing
   * was written; `current` is what the store holds now.
   */
  | { ok: false; reason: 'conflict'; current: OfficeDocument }
  | { ok: false; reason: 'not-found' }
  /**
   * The store could not write: storage is full, the network is down. `limit`
   * when the store named one; `readOnly` when the document is someone else's,
   * shared to be read. Trying again helps with neither.
   */
  | { ok: false; reason: 'unavailable'; message: string; limit?: StoreLimit; readOnly?: true };

export type CreateResult =
  | { ok: true; document: OfficeDocument }
  | { ok: false; reason: 'unavailable'; message: string; limit?: StoreLimit };

/** Everything a store holds, for «Last ned alt». */
export interface OfficeExport {
  format: 'loskontoret-export';
  version: 1;
  exportedAt: string;
  documents: OfficeDocument[];
  /**
   * Records the app could not read (written by a newer version, or damaged),
   * exactly as stored, so an export never silently leaves something out.
   */
  unreadable: { id: string; raw: unknown }[];
}

/** What came of a change to how a document is shared. Refusals are values. */
export type SharingResult =
  | { ok: true; sharing: Sharing }
  /** Not there, or not the reader's own to share. */
  | { ok: false; reason: 'not-found' }
  /** A group the owner is not in. */
  | { ok: false; reason: 'invalid-groups' }
  /** The owner may not make a public link (`Sharing.linkRefusal` says why, the host being unable to as well). */
  | { ok: false; reason: 'link-not-allowed' }
  | { ok: false; reason: 'unavailable'; message: string };

/**
 * How a store that can share does it: a host's, which knows the reader's
 * groups. A store in the browser has none, and the app then offers no
 * sharing. Only the owner shares; the host refuses anyone else.
 */
export interface SharingStore {
  /** How a document is shared; null for one that is not there or not the reader's. A read that fails rejects. */
  get(id: string): Promise<Sharing | null>;
  /** Shares it with exactly these groups. */
  setGroups(id: string, groupIds: readonly string[]): Promise<SharingResult>;
  /** Makes its public link, or a new one in place of the old, which stops working. Its token is in the answer, and in the sharing from then on. */
  makeLink(
    id: string
  ): Promise<(SharingResult & { ok: false }) | { ok: true; sharing: Sharing; token: string }>;
  /** Turns its public link off. */
  revokeLink(id: string): Promise<SharingResult>;
}

/**
 * The app's only connection to the outside: where documents live. The app
 * never reads or writes documents any other way, so moving it to another
 * backend is writing one more implementation of this.
 *
 * Expected failures of a write are values, not exceptions: a save that lost
 * a race answers `conflict`, and a store that cannot write answers
 * `unavailable`. A read (`list`, `get`, `export`) or a delete that a store
 * cannot do at all (no network) rejects; the stores in the browser never do.
 */
export interface OfficeStore {
  /** Every document the app can read, newest change first: the reader's own, and those shared with them (`access: "read"`). */
  list(): Promise<DocumentSummary[]>;
  get(id: string): Promise<OfficeDocument | null>;
  /** Stores a new document at revision 1. */
  create(document: NewDocument): Promise<CreateResult>;
  /**
   * Saves the change if the stored revision still is `expectedRevision`, and
   * raises the revision by one.
   */
  save(id: string, change: DocumentChange, expectedRevision: number): Promise<SaveResult>;
  /** Whether there was a document to delete. */
  delete(id: string): Promise<boolean>;
  /** The reader's own documents only, never one shared with them. */
  export(): Promise<OfficeExport>;
  /** Sharing, where the store can; absent in the browser's own stores. */
  sharing?: SharingStore;
}

/** Newest change first; the title breaks a tie so the order is stable. */
export function byLastChanged(a: DocumentSummary, b: DocumentSummary): number {
  return b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title);
}

/** Whether a document is someone else's, shared with the reader to read. */
export const isShared = (document: Pick<OfficeDocument, 'access'>): boolean =>
  document.access === 'read';

export function summaryOf(document: OfficeDocument): DocumentSummary {
  const { body: _body, ...summary } = document;
  return summary;
}
