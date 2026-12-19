import type { DocumentChange, OfficeDocument, OfficeStore, StoreLimit } from '../store';

export type AutosaveState =
  /** What the store holds is what the page shows. */
  | { status: 'saved'; revision: number; updatedAt: string }
  /** A change waits for the debounce, or a save is on its way. */
  | { status: 'saving'; revision: number; updatedAt: string }
  /** The store has a newer revision than the one this page started from. Saving has stopped. */
  | { status: 'conflict'; revision: number; updatedAt: string; current: OfficeDocument }
  /** The document is gone, or the store could not write. The next change tries again. */
  | {
      status: 'error';
      revision: number;
      updatedAt: string;
      reason: 'not-found' | 'unavailable';
      /** The limit of the store the save ran into, when it named one. */
      limit?: StoreLimit;
    };

export interface AutosaveOptions {
  /** Milliseconds of quiet before a change is saved. */
  delay?: number;
  onState: (state: AutosaveState) => void;
}

/**
 * Saves one document as it is edited: single writer, last change wins, one
 * save at a time. Each save names the revision the page holds; a store that
 * has moved on answers `conflict`, and saving stops until the page has chosen
 * what to keep.
 */
export class Autosave {
  private revision: number;
  private updatedAt: string;
  private pending: DocumentChange | null = null;
  /** The last change told of, until a save of it has gone through. */
  private latest: DocumentChange | null = null;
  private conflicted = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private stopped = false;
  private readonly delay: number;
  private readonly onState: (state: AutosaveState) => void;

  constructor(
    private readonly store: OfficeStore,
    private readonly id: string,
    start: { revision: number; updatedAt: string },
    options: AutosaveOptions
  ) {
    this.revision = start.revision;
    this.updatedAt = start.updatedAt;
    this.delay = options.delay ?? 600;
    this.onState = options.onState;
  }

  /** Tells of a change. It is saved after the debounce, or at {@link flush}. */
  change(change: DocumentChange): void {
    if (this.stopped) return;
    this.pending = change;
    this.latest = change;
    this.onState({ status: 'saving', revision: this.revision, updatedAt: this.updatedAt });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }

  /**
   * Saves what is pending now. Resolves to whether everything is saved: false
   * after a conflict, or when the store could not write.
   */
  flush(): Promise<boolean> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running.then(() => this.latest === null && !this.conflicted);
  }

  /**
   * What the page holds that the store does not, with the revision it started
   * from: a change still waiting, on its way, or refused. Null when all is saved.
   */
  unsaved(): (DocumentChange & { revision: number }) | null {
    return this.latest ? { ...this.latest, revision: this.revision } : null;
  }

  /** Stops for good. Flush first to keep the last change. */
  dispose(): void {
    this.stopped = true;
    this.pending = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private async run(): Promise<void> {
    while (this.pending && !this.stopped) {
      const change = this.pending;
      this.pending = null;
      const result = await this.store.save(this.id, change, this.revision);
      const at = { revision: this.revision, updatedAt: this.updatedAt };
      if (result.ok) {
        this.revision = result.document.revision;
        this.updatedAt = result.document.updatedAt;
        if (this.latest === change) this.latest = null;
        if (!this.pending && !this.stopped) {
          this.onState({ status: 'saved', revision: this.revision, updatedAt: this.updatedAt });
        }
      } else if (result.reason === 'conflict') {
        this.stopped = true;
        this.conflicted = true;
        this.onState({ status: 'conflict', ...at, current: result.current });
      } else {
        // Keep the change: the next edit, or a flush, tries again.
        this.pending ??= change;
        const limit = result.reason === 'unavailable' ? result.limit : undefined;
        this.onState({
          status: 'error',
          ...at,
          reason: result.reason,
          ...(limit ? { limit } : {}),
        });
        return;
      }
    }
  }
}
