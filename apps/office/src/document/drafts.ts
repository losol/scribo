import type { SerializedEditorState } from 'lexical';

import type { OfficeDocument } from '../store';
import { isBody } from './envelope';

/**
 * What a page held that its store did not, when the page was closed.
 *
 * A store's save is asynchronous (the local one waits for a lock, a server
 * one for the network), and a browser does not wait for it while a page is
 * closing. So at that moment the page writes its unsaved text here, in one
 * synchronous step, and saves it properly the next time the document is
 * opened. A draft is not a document: it is not listed, and it is gone as soon
 * as a save has gone through.
 */
export interface Draft {
  title: string;
  body: SerializedEditorState;
  /** The revision the page had when it made the change. */
  revision: number;
}

export const DRAFT_KEY_PREFIX = 'loskontoret:draft:';

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Drafts {
  read(id: string): Draft | null;
  /** Whether the draft was kept. */
  write(id: string, draft: Draft): boolean;
  clear(id: string): void;
}

/** Drafts in a storage that writes at once, or none where there is no such storage. */
export function drafts(storage: DraftStorage | null): Drafts {
  const keyOf = (id: string) => `${DRAFT_KEY_PREFIX}${id}`;
  return {
    read(id) {
      try {
        const raw: unknown = JSON.parse(storage?.getItem(keyOf(id)) ?? 'null');
        if (typeof raw !== 'object' || raw === null) return null;
        const { title, body, revision } = raw as Record<string, unknown>;
        if (typeof title !== 'string' || typeof revision !== 'number' || !isBody(body)) return null;
        return { title, body, revision };
      } catch {
        return null;
      }
    },
    write(id, draft) {
      if (!storage) return false;
      try {
        const { title, body, revision } = draft;
        storage.setItem(keyOf(id), JSON.stringify({ title, body, revision }));
        return true;
      } catch {
        return false;
      }
    },
    clear(id) {
      try {
        storage?.removeItem(keyOf(id));
      } catch {
        // Nothing to clear where nothing can be kept.
      }
    },
  };
}

/** The drafts of this browser. */
export function browserDrafts(): Drafts {
  try {
    return drafts(window.localStorage);
  } catch {
    return drafts(null);
  }
}

/**
 * What a page starts from: the stored document, or the draft left when it was
 * last closed. A restored document keeps the draft's revision, so its first
 * save is an ordinary one: it goes through if the store still is where the
 * draft started, and is a conflict, with the usual two choices, if not.
 *
 * A draft that says what the store already holds (the save at closing went
 * through after all) is no draft.
 */
export function startFrom(
  stored: OfficeDocument,
  draft: Draft | null
): { document: OfficeDocument; restored: boolean } {
  const same =
    draft !== null &&
    draft.title === stored.title &&
    JSON.stringify(draft.body) === JSON.stringify(stored.body);
  if (!draft || same) return { document: stored, restored: false };
  return { document: { ...stored, ...draft }, restored: true };
}
