import { createContext, useContext } from 'react';

import type { Host } from '../host';

/** The host that keeps the documents, or null when they are kept in this browser. */
export const HostContext = createContext<Pick<
  Host,
  'name' | 'home' | 'alternates' | 'publicPage'
> | null>(null);

/** What the place the documents are kept is called, or null for this browser. */
export function useHostName(): string | null {
  return useContext(HostContext)?.name ?? null;
}

/** Where a public link opens, when the host offers public links; null otherwise. */
export function usePublicPage(): string | null {
  return useContext(HostContext)?.publicPage ?? null;
}
