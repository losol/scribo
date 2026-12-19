import type { Book } from '@eventuras/scribo-book-core/book';
import {
  type BookLayout,
  layoutBook,
  type PrinterProfile,
} from '@eventuras/scribo-book-core/layout';
import type { Template } from '@eventuras/scribo-book-core/templates';
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BookCover, BookPage, slotKey } from './book-page.js';
import type { ImageUrl } from './images.js';
import { type BookLabels, labelsWith } from './labels.js';
import { type BookStop, bookStops, stopIndex } from './stops.js';

export interface BookViewProps {
  book: Book;
  imageUrl: ImageUrl;
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** Gives the cover its spine. On screen it only moves where the cover's panels meet. */
  printer?: PrinterProfile;
  /** A layout made already, where the host has one. It must be for the screen. */
  layout?: BookLayout;
  /**
   * Facing pages, one page at a time, or (`auto`, when not said) facing pages
   * where the view is at least `singleBelow` pixels wide.
   */
  pages?: 'auto' | 'spread' | 'single';
  /** The width in pixels under which `auto` shows one page. 640 when not said. */
  singleBelow?: number;
  /** The stop shown, by its address, where the host keeps it (in the URL, say). */
  at?: string;
  /** The stop shown first, where the view keeps it itself. The front cover when not said. */
  defaultAt?: string;
  onAtChange?: (key: string, stop: BookStop) => void;
  /** Draw the two buttons and the position. On when not said; off for a host with its own. */
  controls?: boolean;
  /** The level of a `title` text on a page. 2 when not said. */
  headingLevel?: number;
  /** How wide the view is drawn, as a CSS length, for the photos' `sizes`. `100vw` when not said. */
  drawnWidth?: string;
  labels?: Partial<BookLabels>;
  className?: string;
}

/**
 * The book as pages: the front cover, page 1, the spreads, the last page and
 * the back cover, one stop at a time. The arrow keys, Home and End turn the
 * pages when the view has focus. Nothing moves when a page turns; a host that
 * wants a transition adds it, and leaves it out under `prefers-reduced-motion`.
 */
export function BookView({
  book,
  imageUrl,
  templates,
  printer,
  layout: given,
  pages = 'auto',
  singleBelow = 640,
  at,
  defaultAt,
  onAtChange,
  controls = true,
  headingLevel = 2,
  drawnWidth = '100vw',
  labels,
  className,
}: BookViewProps): ReactNode {
  const words = labelsWith(labels);
  const layout = useMemo(
    () =>
      given ??
      layoutBook(book, {
        target: 'screen',
        ...(templates ? { templates } : {}),
        ...(printer ? { printer } : {}),
      }),
    [given, book, templates, printer]
  );

  const root = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const element = root.current;
    if (pages !== 'auto' || !element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setNarrow(entry.contentRect.width < singleBelow);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [pages, singleBelow]);
  const mode = pages === 'auto' ? (narrow ? 'single' : 'spread') : pages;

  const stops = useMemo(() => bookStops(layout, mode), [layout, mode]);
  const [own, setOwn] = useState(defaultAt);
  const index = stopIndex(stops, at ?? own);
  const stop = stops[index] ?? stops[0];
  if (!stop) return null;

  const go = (to: number) => {
    const next = stops[Math.min(stops.length - 1, Math.max(0, to))];
    if (!next || next.key === stop.key) return;
    setOwn(next.key);
    onAtChange?.(next.key, next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      PageUp: index - 1,
      PageDown: index + 1,
      Home: 0,
      End: stops.length - 1,
    };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(to);
  };

  const half = mode === 'spread' ? `calc(${drawnWidth} / 2)` : drawnWidth;
  const shared = { book, imageUrl, headingLevel, drawnWidth: half, ...(labels ? { labels } : {}) };
  // In spreads a cover or a lone page keeps its own side, with nothing beside it.
  const empty = <div className="scribo-book-blank" aria-hidden="true" style={{ flex: '1 1 0' }} />;
  const shownPages = stop.pages.flatMap((number) => layout.pages[number - 1] ?? []);
  const first = shownPages[0];

  let stage: ReactNode;
  let shown: string;
  if (stop.kind === 'front' || stop.kind === 'back') {
    const cover = <BookCover {...shared} cover={layout.cover} panel={stop.kind} />;
    shown = stop.kind === 'front' ? words.frontCover : words.backCover;
    stage =
      mode === 'single' ? (
        cover
      ) : stop.kind === 'front' ? (
        <>
          {empty}
          {cover}
        </>
      ) : (
        <>
          {cover}
          {empty}
        </>
      );
  } else {
    const across = new Set(
      (first?.items ?? []).flatMap((item) =>
        item.kind === 'photo' && item.across ? [slotKey(item.at)] : []
      )
    );
    const drawn = shownPages.map((page, position) => (
      <BookPage
        key={page.number}
        {...shared}
        page={page}
        {...(position > 0 ? { continued: across } : {})}
      />
    ));
    shown = stop.pages.map((number) => words.page(number)).join(', ');
    stage =
      mode === 'single' || shownPages.length !== 1 ? (
        drawn
      ) : first?.side === 'right' ? (
        <>
          {empty}
          {drawn}
        </>
      ) : (
        <>
          {drawn}
          {empty}
        </>
      );
  }

  return (
    <div
      ref={root}
      role="group"
      className={['scribo-book-view', className].filter(Boolean).join(' ')}
      data-pages={mode}
      data-at={stop.key}
      aria-label={book.title}
      lang={book.language}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the view takes focus so the arrow keys can turn its pages
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <div className="scribo-book-stage" style={{ display: 'flex', alignItems: 'flex-start' }}>
        {stage}
      </div>
      {controls ? (
        <div className="scribo-book-controls">
          <button
            type="button"
            className="scribo-book-previous"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            {words.previous}
          </button>
          <span className="scribo-book-position" aria-live="polite">
            {words.position(shown, layout.pages.length)}
          </span>
          <button
            type="button"
            className="scribo-book-next"
            disabled={index === stops.length - 1}
            onClick={() => go(index + 1)}
          >
            {words.next}
          </button>
        </div>
      ) : null}
    </div>
  );
}
