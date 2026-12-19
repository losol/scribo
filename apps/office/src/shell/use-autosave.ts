import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Autosave, type AutosaveState } from '../document/autosave';
import { browserDrafts } from '../document/drafts';
import type { DocumentChange, OfficeDocument } from '../store';
import { useStore } from './store-context';

/**
 * Autosave for the document a page shows: `change` tells of an edit, the
 * state says whether it is saved, and `flush` saves now and tells whether
 * everything is.
 *
 * A save is asynchronous, and a browser does not wait for one while a page
 * closes. So when the page is hidden or closed, what is not saved is first
 * written as a draft, in one synchronous step, and then saved if there is
 * time. The draft is cleared when a save has gone through; one that is left
 * is picked up the next time the document is opened (`startFrom`).
 */
export function useAutosave(document: Pick<OfficeDocument, 'id' | 'revision' | 'updatedAt'>): {
  state: AutosaveState;
  change: (change: DocumentChange) => void;
  flush: () => Promise<boolean>;
  clearDraft: () => void;
} {
  const store = useStore();
  const kept = useMemo(() => browserDrafts(), []);
  const [state, setState] = useState<AutosaveState>({
    status: 'saved',
    revision: document.revision,
    updatedAt: document.updatedAt,
  });
  // Where a new Autosave starts from, should the effect below run again.
  const latest = useRef({ revision: document.revision, updatedAt: document.updatedAt });
  const autosave = useRef<Autosave | null>(null);

  useEffect(() => {
    const current = new Autosave(store, document.id, latest.current, {
      onState: (next) => {
        latest.current = { revision: next.revision, updatedAt: next.updatedAt };
        if (next.status === 'saved') kept.clear(document.id);
        setState(next);
      },
    });
    autosave.current = current;
    const leave = () => {
      const unsaved = current.unsaved();
      if (unsaved) kept.write(document.id, unsaved);
      void current.flush();
    };
    const onVisibility = () => {
      if (window.document.visibilityState === 'hidden') leave();
    };
    window.addEventListener('pagehide', leave);
    window.document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.document.removeEventListener('visibilitychange', onVisibility);
      autosave.current = null;
      void current.flush().finally(() => current.dispose());
    };
  }, [store, kept, document.id]);

  const change = useCallback((next: DocumentChange) => autosave.current?.change(next), []);
  const flush = useCallback(() => autosave.current?.flush() ?? Promise.resolve(true), []);
  const clearDraft = useCallback(() => kept.clear(document.id), [kept, document.id]);
  return { state, change, flush, clearDraft };
}
