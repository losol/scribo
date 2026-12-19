import { Button } from '@eventuras/ratio-ui/core/Button';
import { CopyButton } from '@eventuras/ratio-ui/core/CopyButton';
import { Dialog } from '@eventuras/ratio-ui/layout/Dialog';
import { type JSX, useEffect, useState } from 'react';

import { publicLinkOf, type Sharing } from '../document/sharing';
import { formatWhen, useLocale } from '../messages';
import type { DocumentSummary, SharingResult } from '../store';
import { usePublicPage } from './host-context';
import { useStore } from './store-context';

type Loaded =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'missing' }
  | { status: 'ready'; sharing: Sharing };

/**
 * Who sees one's own document: the groups one is in, each a box to share it
 * with or not. A change is sent at once; the host checks that the owner is
 * in each group and answers with how it is shared now. Members read, they do
 * not change it. Offered only where the store can share (`store.sharing`).
 *
 * Then its public link, where the host offers them (`los-office:public-page`):
 * made, made anew in place of the old, or turned off. The host sends the
 * owner its token whenever they look, so the address is shown, with «Kopier
 * lenke», each time the dialog opens. A link the host can't show again (made
 * before it could) is said to be on, with «Lag ny lenke» to get one that can
 * be copied, the old one then stopping. The host says whether the owner may
 * make one, and why not.
 */
export function ShareDialog({
  document,
  onClose,
}: {
  document: DocumentSummary;
  onClose: () => void;
}): JSX.Element {
  const store = useStore();
  const { m, locale } = useLocale();
  const publicPage = usePublicPage();
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let current = true;
    void (store.sharing?.get(document.id) ?? Promise.resolve(null)).then(
      (sharing) =>
        current && setLoaded(sharing ? { status: 'ready', sharing } : { status: 'missing' }),
      () => current && setLoaded({ status: 'unreachable' })
    );
    return () => {
      current = false;
    };
  }, [store, document.id, generation]);

  /** Takes in what a change came to, and says why when it didn't go through. */
  const settle = (result: SharingResult) => {
    if (result.ok) {
      setLoaded({ status: 'ready', sharing: result.sharing });
      setProblem('');
    } else if (result.reason === 'not-found') setLoaded({ status: 'missing' });
    // No longer allowed since the dialog opened: read again, which says why.
    else if (result.reason === 'link-not-allowed') setGeneration((value) => value + 1);
    else if (result.reason === 'invalid-groups') {
      // A family they have left since the dialog opened: say so, and read the families again.
      setProblem(m.shareGroupGone);
      setGeneration((value) => value + 1);
    } else setProblem(m.shareFailed);
  };

  const toggle = async (sharing: Sharing, groupId: string, on: boolean) => {
    if (!store.sharing) return;
    const groups = sharing.groups.map((group) =>
      group.id === groupId ? { ...group, shared: on } : group
    );
    // The box shows the change at once; one that does not go through is put back.
    setLoaded({ status: 'ready', sharing: { ...sharing, groups } });
    setBusy(true);
    try {
      const result = await store.sharing.setGroups(
        document.id,
        groups.filter((group) => group.shared).map((group) => group.id)
      );
      if (!result.ok && result.reason !== 'not-found') setLoaded({ status: 'ready', sharing });
      settle(result);
    } finally {
      setBusy(false);
    }
  };

  const makeLink = async () => {
    if (!store.sharing || !publicPage) return;
    setBusy(true);
    try {
      const result = await store.sharing.makeLink(document.id);
      if (result.ok) {
        // The address is the sharing's from now on; the answer's token is the same, should the sharing lack it.
        const link = result.sharing.link
          ? { ...result.sharing.link, token: result.sharing.link.token ?? result.token }
          : null;
        setLoaded({ status: 'ready', sharing: { ...result.sharing, link } });
        setProblem(
          publicLinkOf(window.location.origin, publicPage, result.token) ? '' : m.shareFailed
        );
      } else settle(result);
    } catch {
      setProblem(m.shareFailed);
    } finally {
      setBusy(false);
    }
  };

  const revokeLink = async () => {
    if (!store.sharing) return;
    setBusy(true);
    try {
      settle(await store.sharing.revokeLink(document.id));
    } catch {
      setProblem(m.shareFailed);
    } finally {
      setBusy(false);
    }
  };

  /** The link's address, when the host sent its token. */
  const address =
    loaded.status === 'ready' && loaded.sharing.link?.token && publicPage
      ? publicLinkOf(window.location.origin, publicPage, loaded.sharing.link.token)
      : null;

  return (
    <Dialog isOpen size="md" onClose={onClose} labels={{ close: m.close }}>
      <Dialog.Header>
        <Dialog.Heading>{m.shareTitle(document.title)}</Dialog.Heading>
      </Dialog.Header>
      <Dialog.Content>
        <div
          className="office-share"
          data-testid="share-dialog"
          aria-busy={busy || loaded.status === 'loading'}
        >
          {loaded.status === 'loading' && <p className="office-loading" aria-busy="true" />}
          {loaded.status === 'unreachable' && (
            <div className="office-share-problem" role="alert">
              <p className="m-0">{m.loadFailedText}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGeneration((value) => value + 1)}
              >
                {m.tryAgain}
              </Button>
            </div>
          )}
          {loaded.status === 'missing' && <p className="m-0">{m.notFoundTextAt}</p>}
          {loaded.status === 'ready' && (
            <>
              <section className="office-share-part" aria-labelledby="share-groups">
                <h3 id="share-groups">{m.shareWith}</h3>
                {loaded.sharing.groups.length === 0 ? (
                  <p className="office-share-note" data-testid="no-groups">
                    {m.shareNoGroups}
                  </p>
                ) : (
                  <ul className="office-share-groups">
                    {loaded.sharing.groups.map((group) => (
                      <li key={group.id}>
                        <label className="office-share-group">
                          <input
                            type="checkbox"
                            checked={group.shared}
                            disabled={busy}
                            onChange={(event) =>
                              void toggle(loaded.sharing, group.id, event.target.checked)
                            }
                            data-testid="share-group"
                          />
                          <span>{group.name}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="office-share-note">{m.shareGroupsNote}</p>
              </section>
              {publicPage && (
                <section
                  className="office-share-part"
                  aria-labelledby="share-link"
                  data-testid="share-link"
                >
                  <h3 id="share-link">{m.publicLinkOn}</h3>
                  {loaded.sharing.link && address && (
                    <div className="office-share-made">
                      <label className="office-share-address">
                        <span className="sr-only">{m.linkAddress}</span>
                        <input
                          type="text"
                          readOnly
                          value={address}
                          onFocus={(event) => event.target.select()}
                          data-testid="share-link-address"
                        />
                      </label>
                      <CopyButton
                        value={address}
                        showLabel
                        aria-label={m.copyLink}
                        labels={{ copy: m.copyLink, copied: m.copied }}
                        testId="share-link-copy"
                      />
                    </div>
                  )}
                  {loaded.sharing.link && (
                    <>
                      <p className="m-0" data-testid="share-link-on">
                        {m.linkMade(formatWhen(loaded.sharing.link.createdAt, locale))}
                      </p>
                      {!address && (
                        <p className="office-share-note" data-testid="share-link-hidden">
                          {loaded.sharing.mayMakeLink
                            ? `${m.linkNotShown} ${m.linkNotShownMakeNew}`
                            : m.linkNotShown}
                        </p>
                      )}
                      <div className="office-share-actions">
                        {loaded.sharing.mayMakeLink && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => void makeLink()}
                            testId="share-link-new"
                          >
                            {m.makeNewLink}
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => void revokeLink()}
                          testId="share-link-off"
                        >
                          {m.revokeLink}
                        </Button>
                      </div>
                      {loaded.sharing.mayMakeLink && address && (
                        <p className="office-share-note">{m.makeNewLinkNote}</p>
                      )}
                    </>
                  )}
                  {!loaded.sharing.link && loaded.sharing.mayMakeLink && (
                    <div className="office-share-actions">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void makeLink()}
                        testId="share-link-make"
                      >
                        {m.makeLink}
                      </Button>
                    </div>
                  )}
                  {!loaded.sharing.mayMakeLink && (
                    <p className="office-share-note" data-testid="share-link-refused">
                      {m.linkRefused[loaded.sharing.linkRefusal ?? 'unknown']}
                    </p>
                  )}
                  <p className="office-share-note">{m.linkNote}</p>
                </section>
              )}
              {problem && (
                <p className="office-warning" role="alert">
                  {problem}
                </p>
              )}
            </>
          )}
        </div>
      </Dialog.Content>
      <Dialog.Footer>
        <Button variant="primary" onClick={onClose} testId="share-done">
          {m.done}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
