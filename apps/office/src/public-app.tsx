import { Button } from '@eventuras/ratio-ui/core/Button';
import { EmptyState } from '@eventuras/ratio-ui/core/EmptyState';
import { Link } from '@eventuras/ratio-ui/icons';
import { ChordsLabelsContext } from '@eventuras/scribo-chords/react';
import { type JSX, useCallback, useEffect, useMemo, useState } from 'react';

import { type PublicAnswer, readPublicAnswer, tokenOfHash } from './document/sharing';
import type { PublicHost } from './host';
import {
  CATALOGS,
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_NAMES,
  LOCALES,
  type Locale,
  LocaleContext,
} from './messages';
import { ReadOnlyDocument } from './shell/read-only-document';

/** The header the public API reads a link's token from: never the address, which logs and referrers keep. */
const TOKEN_HEADER = 'office-share-token';

type Shown = { status: 'loading' } | PublicAnswer;

/**
 * The page a public link opens (`…/delt#<token>`): one document to read, and
 * nothing else of the app. No store, no list, no drafts, no saving. The token
 * is taken from the address's fragment, which the browser never sends, and
 * sent to the host's public API in a header, without cookies, never cached
 * and with no referrer. The page's title stays the app's name, so a tab or a
 * history entry says nothing of the document. See the README, «The public
 * link».
 */
export function PublicApp({ host }: { host: PublicHost }): JSX.Element {
  const [locale, setLocaleState] = useState<Locale>(() =>
    isLocale(host.lang) ? host.lang : DEFAULT_LOCALE
  );
  const setLocale = useCallback(
    (next: Locale) => {
      // The page in another language has its own address: go there, with the same link.
      const elsewhere = host.alternates[next];
      if (elsewhere) {
        if (next !== locale) window.location.assign(`${elsewhere}${window.location.hash}`);
        return;
      }
      setLocaleState(next);
    },
    [host, locale]
  );
  const m = CATALOGS[locale];
  const context = useMemo(() => ({ locale, m, setLocale }), [locale, m, setLocale]);

  const [hash, setHash] = useState(() => window.location.hash);
  const [generation, setGeneration] = useState(0);
  /** The host's answer, and to which asking: a token and a try. Another asking shows as loading until it is answered. */
  const [answer, setAnswer] = useState<{ asked: string; shown: PublicAnswer } | null>(null);
  const token = tokenOfHash(hash);
  const asked = `${token}:${generation}`;
  const shown: Shown = !token
    ? { status: 'broken' }
    : answer?.asked === asked
      ? answer.shown
      : { status: 'loading' };

  useEffect(() => {
    const changed = () => setHash(window.location.hash);
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);

  useEffect(() => {
    if (!token) return;
    let current = true;
    const settle = (next: PublicAnswer) => {
      if (current) setAnswer({ asked: `${token}:${generation}`, shown: next });
    };
    window
      .fetch(host.api, {
        headers: { [TOKEN_HEADER]: token, accept: 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      })
      .then(readPublicAnswer)
      .then(settle, () => settle({ status: 'unreachable' }));
    return () => {
      current = false;
    };
  }, [host.api, token, generation]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = m.appName;
  }, [locale, m]);

  return (
    <LocaleContext.Provider value={context}>
      <ChordsLabelsContext.Provider value={m.chords}>
        <div className="office-page">
          <header className="office-bar">
            <span className="office-brand">{m.appName}</span>
            <span className="grow" />
            {host.home && (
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
          <main className="office-main" data-testid="public-page" data-status={shown.status}>
            {shown.status === 'loading' && <p className="office-loading" aria-busy="true" />}
            {shown.status === 'broken' && (
              <EmptyState title={m.linkBrokenTitle} description={m.linkBrokenText} />
            )}
            {shown.status === 'unreadable' && (
              <EmptyState title={m.linkUnreadableTitle} description={m.linkUnreadableText} />
            )}
            {shown.status === 'unreachable' && (
              <EmptyState
                title={m.linkLoadFailedTitle}
                description={m.linkLoadFailedText}
                action={
                  <Button
                    variant="primary"
                    testId="open-again"
                    onClick={() => setGeneration((value) => value + 1)}
                  >
                    {m.tryAgain}
                  </Button>
                }
              />
            )}
            {shown.status === 'ready' && (
              <>
                <p className="office-who-sees" data-testid="public-note">
                  <Link size={16} aria-hidden="true" />
                  <span>{m.publicReadNote}</span>
                </p>
                <ReadOnlyDocument document={shown.document} />
              </>
            )}
          </main>
        </div>
      </ChordsLabelsContext.Provider>
    </LocaleContext.Provider>
  );
}
