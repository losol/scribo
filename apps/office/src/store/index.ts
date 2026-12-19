export { type HttpStoreOptions, httpStore, StoreUnreachable } from './http-store';
export {
  DOCUMENT_KEY_PREFIX,
  type KeyValueStorage,
  type LocalStoreOptions,
  type Locks,
  localStore,
  tabLocks,
} from './local-store';
export { memoryStore, type StoreOptions } from './memory-store';
export type {
  CreateResult,
  DocumentChange,
  DocumentSummary,
  NewDocument,
  OfficeDocument,
  OfficeExport,
  OfficeStore,
  SaveResult,
  SharingResult,
  SharingStore,
  StoreLimit,
} from './office-store';
export { isShared, summaryOf } from './office-store';
