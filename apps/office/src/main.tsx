import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app';
import { type Host, readHost, readPublicHost } from './host';
import { PublicApp } from './public-app';
import { httpStore, localStore, memoryStore, type OfficeStore } from './store';

const SIGNED_OUT_KEY = 'loskontoret:signed-out-at';

/**
 * The host's answer to a reader it no longer knows is 401. The page itself is
 * the host's to guard, so loading it again takes the reader through signing
 * in; what they had not saved is written as a draft on the way out (see the
 * README, «Drafts»). Once a minute at most, so a host that keeps answering
 * 401 does not make the page spin.
 */
function signedOut(): void {
  try {
    const last = Number(window.sessionStorage.getItem(SIGNED_OUT_KEY) ?? '0');
    if (Date.now() - last < 60_000) return;
    window.sessionStorage.setItem(SIGNED_OUT_KEY, String(Date.now()));
  } catch {
    // Without session storage there is nothing to stop a loop with: stay.
    return;
  }
  window.location.reload();
}

/** The browser's `fetch` on the host's own address: the session cookie says who is reading. */
const hostFetch: typeof fetch = async (input, init) => {
  const response = await window.fetch(input, init);
  if (response.status === 401) signedOut();
  return response;
};

/**
 * The one place a store is chosen. A host that keeps the documents says so in
 * the page (`src/host.ts`), and the app then reads and writes them there.
 * Without that word they live in the browser's localStorage (see the README,
 * «The store»).
 */
function chooseStore(host: Host | null): { store: OfficeStore; kept: boolean } {
  if (host) return { store: httpStore({ baseUrl: host.api, fetch: hostFetch }), kept: true };
  try {
    // Reading the property itself throws where storage is blocked.
    const storage = window.localStorage;
    storage.getItem('loskontoret:probe');
    return { store: localStore(storage), kept: true };
  } catch {
    return { store: memoryStore(), kept: false };
  }
}

const root = document.getElementById('root');
// The page a public link opens reads one document, and has no store at all.
const publicHost = readPublicHost(document);
if (root && publicHost) {
  createRoot(root).render(
    <StrictMode>
      <PublicApp host={publicHost} />
    </StrictMode>
  );
} else if (root) {
  const host = readHost(document);
  const { store, kept } = chooseStore(host);
  createRoot(root).render(
    <StrictMode>
      <App store={store} kept={kept} host={host} />
    </StrictMode>
  );
}
