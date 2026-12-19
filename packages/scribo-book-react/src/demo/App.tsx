import { layoutBook } from '@eventuras/scribo-book-core/layout';
import {
  BookCover,
  BookFlow,
  BookOutline,
  BookView,
  bookStops,
  stopOfPage,
} from '@eventuras/scribo-book-react/reader';
import { useMemo, useState } from 'react';
import { demoBook } from './book.js';
import { pictureUrl } from './pictures.js';

type Showing = 'pages' | 'flow' | 'cover';
const VIEWS: { id: Showing; name: string }[] = [
  { id: 'pages', name: 'Pages' },
  { id: 'flow', name: 'One column' },
  { id: 'cover', name: 'Cover sheet' },
];

export function App() {
  const book = useMemo(demoBook, []);
  const layout = useMemo(() => layoutBook(book, { target: 'screen' }), [book]);
  const [showing, setShowing] = useState<Showing>('pages');
  const [at, setAt] = useState('front');

  return (
    <div className="demo-page">
      <header className="demo-bar">
        <h1>Scribo Books</h1>
        <div className="demo-views" role="group" aria-label="View">
          {VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              aria-pressed={showing === view.id}
              onClick={() => setShowing(view.id)}
            >
              {view.name}
            </button>
          ))}
        </div>
      </header>
      <p className="demo-lede">
        One stored book, drawn three ways by <code>@eventuras/scribo-book-react/reader</code>. The
        pictures are drawn by the demo; a host hands in the addresses of its photos.
      </p>

      {showing === 'pages' ? (
        <>
          <BookView
            book={book}
            layout={layout}
            imageUrl={pictureUrl}
            at={at}
            onAtChange={setAt}
            drawnWidth="min(100vw, 880px)"
          />
          <BookOutline
            book={book}
            pages
            href={(entry) => `#${stopOfPage(bookStops(layout, 'spread'), entry.page)?.key ?? ''}`}
          />
          <p className="demo-note">
            Click the book and use the arrow keys, Home and End. In a narrow window it shows one
            page at a time. The lines of a text are broken by the layout, from the fonts' own
            widths, so the screen and a print break them alike; the demo loads no font files, so the
            letters here are the browser's own.
          </p>
        </>
      ) : null}

      {showing === 'flow' ? (
        <div className="demo-flow">
          <BookOutline book={book} />
          <BookFlow book={book} imageUrl={pictureUrl} headingLevel={2} sizes="min(100vw, 640px)" />
        </div>
      ) : null}

      {showing === 'cover' ? (
        <>
          <div className="demo-sheet">
            <BookCover
              book={book}
              cover={layout.cover}
              panel="sheet"
              imageUrl={pictureUrl}
              drawnWidth="min(100vw, 880px)"
            />
          </div>
          <p className="demo-note">
            The cover is one sheet: back, spine and front. With no printer's profile the spine has a
            nominal width, and a book this thin has no room for a title on it.
          </p>
        </>
      ) : null}
    </div>
  );
}
