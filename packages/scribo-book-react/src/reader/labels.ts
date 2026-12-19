/**
 * Every word the reader shows or reads aloud. The defaults are English; give
 * other words through the `labels` of a component.
 */
export interface BookLabels {
  /** The name of a page, as a screen reader is told it. */
  page: (number: number) => string;
  frontCover: string;
  backCover: string;
  /** The whole cover laid flat: back, spine and front. */
  coverSheet: string;
  /** The buttons that turn the page. */
  previous: string;
  next: string;
  /** Where the reader is: what is shown, of how many pages. */
  position: (shown: string, pages: number) => string;
  /** The name of the list of chapters. */
  outline: string;
  /** A page number beside a chapter in the outline. */
  outlinePage: (number: number) => string;
}

export const DEFAULT_BOOK_LABELS: BookLabels = {
  page: (number) => `Page ${number}`,
  frontCover: 'Front cover',
  backCover: 'Back cover',
  coverSheet: 'Cover',
  previous: 'Previous',
  next: 'Next',
  position: (shown, pages) => `${shown} of ${pages}`,
  outline: 'Contents',
  outlinePage: (number) => `page ${number}`,
};

export const labelsWith = (labels?: Partial<BookLabels>): BookLabels =>
  labels ? { ...DEFAULT_BOOK_LABELS, ...labels } : DEFAULT_BOOK_LABELS;
