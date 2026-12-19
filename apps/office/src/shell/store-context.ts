import { createContext, useContext } from 'react';

import type { OfficeStore } from '../store';

const StoreContext = createContext<OfficeStore | null>(null);

export const StoreProvider = StoreContext.Provider;

/** The store the app was started with. Components never reach for storage themselves. */
export function useStore(): OfficeStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error('No OfficeStore: wrap the app in <StoreProvider>.');
  return store;
}
