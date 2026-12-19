import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * The app's addresses live in the hash (`#/`, `#/d/<id>`), so the built files
 * can be served from any folder without the server knowing the routes.
 */
export type Route = { page: 'list' } | { page: 'document'; id: string; fresh: boolean };

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const match = /^\/d\/([^/]+)$/.exec(path);
  if (match?.[1]) {
    return { page: 'document', id: decodeURIComponent(match[1]), fresh: query === 'new' };
  }
  return { page: 'list' };
}

export const listHref = '#/';

/** The address of a document. `fresh` marks one just made, so its title is selected to be typed over. */
export function documentHref(id: string, fresh = false): string {
  return `#/d/${encodeURIComponent(id)}${fresh ? '?new' : ''}`;
}

/**
 * Asked before the app leaves the page it shows: resolves to whether it may.
 * The document page sets one, to save first and to stay when that fails.
 */
export type LeaveGuard = () => Promise<boolean>;

let guard: LeaveGuard | null = null;
let forced = false;

/** Sets the guard of the page that is shown. Returns what takes it away again. */
export function setLeaveGuard(next: LeaveGuard): () => void {
  guard = next;
  return () => {
    if (guard === next) guard = null;
  };
}

/** Goes to an address. `force` goes without asking the guard: the page has decided. */
export function navigate(href: string, options: { force?: boolean } = {}): void {
  forced = options.force ?? false;
  if (window.location.hash === href) forced = false;
  window.location.hash = href;
}

/**
 * The route the app shows. It follows the hash, whoever changed it (a link,
 * `navigate`, the browser's back button), but asks the guard first: while the
 * guard says no, the page stays and the address is put back.
 */
export function useRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash);
  const shown = useRef(hash);

  useEffect(() => {
    const show = (next: string) => {
      shown.current = next;
      setHash(next);
    };
    const onChange = () => {
      const next = window.location.hash;
      if (next === shown.current) return;
      const ask = forced ? null : guard;
      forced = false;
      if (!ask) return show(next);
      void ask().then((may) => {
        // The address may have moved again while the guard was asked.
        if (may) show(window.location.hash);
        else window.history.replaceState(null, '', shown.current || listHref);
      });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return useMemo(() => parseRoute(hash), [hash]);
}
