/**
 * The reader: a book drawn in React, with no editor in it.
 *
 * {@link BookFlow} is the book as one column of plain elements, for a phone
 * and for anyone who wants text that reflows. {@link BookView} is the book as
 * pages and spreads, laid out as printed. Both ask the host for each photo's
 * address through `imageUrl`, and ship no stylesheet: the elements carry
 * `scribo-book-` class names for the app to dress, and a page carries only
 * the styles that put its parts in place.
 */
export {
  BookFlow,
  type BookFlowProps,
  BookOutline,
  type BookOutlineProps,
  chapterId,
} from './book-flow.js';
export {
  BookCover,
  type BookCoverProps,
  BookPage,
  type BookPageProps,
} from './book-page.js';
export { BookView, type BookViewProps } from './book-view.js';
export { IMAGE_WIDTHS, type ImageSources, type ImageUrl, imageSources } from './images.js';
export { type BookLabels, DEFAULT_BOOK_LABELS } from './labels.js';
export { type BookStop, bookStops, stopIndex, stopOfPage } from './stops.js';
