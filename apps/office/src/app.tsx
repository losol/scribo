import { Lock } from '@eventuras/ratio-ui/icons';
import { ToastRenderer } from '@eventuras/ratio-ui/toast';
import { ChordsLabelsContext } from '@eventuras/scribo-chords/react';
import { type JSX, useCallback, useEffect, useMemo, useState } from 'react';
import type { Host } from './host';
import {
  CATALOGS,
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
  type Locale,
  LocaleContext,
} from './messages';
import { DocumentList } from './shell/document-list';
import { DocumentPage } from './shell/document-page';
import { HostContext } from './shell/host-context';
import { listHref, useRoute } from './shell/route';
import { StoreProvider } from './shell/store-context';
import type { OfficeStore } from './store';

const LOCALE_KEY = 'loskontoret:locale';

/** The language to start in: the host's, when it serves the page in one; else the reader's last choice. */
function firstLocale(host: Host | null): Locale {
  if (host && isLocale(host.lang)) return host.lang;
  try {
    const stored = window.localStorage.getItem(LOCALE_KEY);
    return isLocale(stored) ? stored : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function App({
  store,
  kept,
  host = null,
}: {
  store: OfficeStore;
  kept: boolean;
  /** The host that keeps the documents, when there is one (`src/host.ts`). */
  host?: Host | null;
}): JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() => firstLocale(host));
  const setLocale = useCallback(
    (next: Locale) => {
      // A host with a page per language has the language in its address: go there, to the same document.
      const elsewhere = host?.alternates[next];
      if (elsewhere) {
        if (next !== locale) window.location.assign(`${elsewhere}${window.location.hash}`);
        return;
      }
      setLocaleState(next);
      try {
        window.localStorage.setItem(LOCALE_KEY, next);
      } catch {
        // The choice lasts for this visit only.
      }
    },
    [host, locale]
  );
  const m = CATALOGS[locale];
  const context = useMemo(() => ({ locale, m, setLocale }), [locale, m, setLocale]);
  const route = useRoute();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = m.appName;
  }, [locale, m]);

  return (
    <LocaleContext.Provider value={context}>
      <ChordsLabelsContext.Provider value={m.chords}>
        <HostContext.Provider value={host}>
          <StoreProvider value={store}>
            <div className="office-page">
              <header className="office-bar">
                <a className="office-brand" href={listHref}>
                  {m.appName}
                </a>
                {/* On the list only: a document's own page says who sees it in its head. */}
                {route.page === 'list' && (
                  <span className="office-private" data-testid="only-you">
                    <Lock size={14} aria-hidden="true" />
                    <span>
                      {store.sharing ? m.onlyYouUnshared : m.onlyYou}
                      <span data-testid="kept-where">
                        , {host ? m.keptAt(host.name) : m.keptHere}
                      </span>
                    </span>
                  </span>
                )}
                <span className="grow" />
                {host?.home && (
                  <a className="office-home" href={host.home} data-testid="host-home">
                    {m.backTo(host.name)}
                  </a>
                )}
                <div className="office-locales" role="group" aria-label={m.language}>
                  {LOCALES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      lang={code}
                      aria-pressed={code === locale}
                      onClick={() => setLocale(code)}
                    >
                      {LOCALE_NAMES[code]}
                    </button>
                  ))}
                </div>
              </header>
              {!kept && (
                <p className="office-warning" role="alert">
                  {m.storageBlocked}
                </p>
              )}
              <main className="office-main">
                {route.page === 'document' ? (
                  <DocumentPage key={route.id} id={route.id} fresh={route.fresh} />
                ) : (
                  <DocumentList />
                )}
              </main>
              {/* «Kopiert», and the like. */}
              <ToastRenderer labels={{ close: m.close }} />
            </div>
          </StoreProvider>
        </HostContext.Provider>
      </ChordsLabelsContext.Provider>
    </LocaleContext.Provider>
  );
}
