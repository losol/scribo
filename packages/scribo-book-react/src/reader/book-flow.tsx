import {
  type Book,
  type FlowNode,
  type FlowPhoto,
  flowBook,
  type OutlineEntry,
  outlineBook,
  type Place,
  placeKey,
} from '@eventuras/scribo-book-core/book';
import type { Template } from '@eventuras/scribo-book-core/templates';
import { createElement, type ReactNode } from 'react';
import { type ImageUrl, imageSources } from './images.js';
import { type BookLabels, labelsWith } from './labels.js';
import { Inline, Paragraphs } from './text.js';

/** The id a chapter's heading has in {@link BookFlow}, and the outline links to. */
export function chapterId(at: Place, prefix = 'scribo-book'): string {
  return `${prefix}-${placeKey(at).replace(/[^A-Za-z0-9_-]+/g, '-')}`;
}

const level = (value: number) => `h${Math.min(6, Math.max(1, Math.round(value)))}`;

export interface BookFlowProps {
  book: Book;
  imageUrl: ImageUrl;
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** The level of the book's title; chapters are one below it. 1 when not said. */
  headingLevel?: number;
  /** Leave out the book's title, where the page around the book shows it. */
  hideTitle?: boolean;
  /** Mark where each page ends, with a rule. */
  pageBreaks?: boolean;
  /** The `sizes` of every photo: how wide the column is. `100vw` when not said. */
  sizes?: string;
  /** What the chapters' ids start with, where one page holds several books. */
  idPrefix?: string;
  labels?: Partial<BookLabels>;
  className?: string;
}

/**
 * The book as one column of plain elements: an article with its title,
 * chapters as sections, photos as figures. It has no look of its own, so it
 * takes the typography and colours of the page it is on.
 */
export function BookFlow({
  book,
  imageUrl,
  templates,
  headingLevel = 1,
  hideTitle = false,
  pageBreaks = false,
  sizes = '100vw',
  idPrefix,
  labels,
  className,
}: BookFlowProps): ReactNode {
  const words = labelsWith(labels);
  const nodes = flowBook(book, { ...(templates ? { templates } : {}), pageBreaks });

  const photo = (item: FlowPhoto, key: number) => {
    const asset = book.assets[item.asset];
    if (!asset) return null;
    const sources = imageSources(asset, imageUrl);
    return (
      <img
        key={key}
        className="scribo-book-photo"
        src={sources.src}
        srcSet={sources.srcSet}
        sizes={sizes}
        width={sources.width}
        height={sources.height}
        alt={item.alt ?? ''}
        loading="lazy"
        decoding="async"
      />
    );
  };

  const draw = (node: FlowNode, key: number, inChapter: boolean): ReactNode => {
    switch (node.kind) {
      case 'chapter': {
        const id = chapterId(node.at, idPrefix);
        return (
          <section key={key} className="scribo-book-chapter" aria-labelledby={id}>
            {createElement(
              level(headingLevel + 1),
              { id, className: 'scribo-book-chapter-title' },
              node.title
            )}
            {node.children.map((child, index) => draw(child, index, true))}
          </section>
        );
      }
      case 'heading':
        // One below what it is under, so no level is skipped.
        return createElement(
          level(headingLevel + (inChapter ? 2 : 1)),
          { key, className: 'scribo-book-heading' },
          <Inline markdown={node.markdown} />
        );
      case 'paragraph':
        return <Paragraphs key={key} markdown={node.markdown} className="scribo-book-paragraph" />;
      case 'quote':
        return (
          <blockquote key={key} className="scribo-book-quote">
            <Paragraphs markdown={node.markdown} />
          </blockquote>
        );
      case 'figure': {
        const photos = node.photos.map(photo).filter(Boolean);
        if (photos.length === 0) return null;
        return (
          <figure key={key} className="scribo-book-figure" data-photos={photos.length}>
            {photos}
            {node.caption ? (
              <figcaption className="scribo-book-caption">
                <Inline markdown={node.caption} />
              </figcaption>
            ) : null}
          </figure>
        );
      }
      case 'page-break':
        return (
          <hr
            key={key}
            className="scribo-book-page-break"
            data-page={node.page}
            aria-label={words.page(node.page)}
          />
        );
    }
  };

  return (
    <article
      className={['scribo-book-flow', className].filter(Boolean).join(' ')}
      lang={book.language}
    >
      {hideTitle
        ? null
        : createElement(level(headingLevel), { className: 'scribo-book-title' }, book.title)}
      {nodes.map((node, index) => draw(node, index, false))}
    </article>
  );
}

export interface BookOutlineProps {
  book: Book;
  templates?: readonly Template[];
  /** Where a chapter's link leads. The chapter's heading in {@link BookFlow} when not said. */
  href?: (entry: OutlineEntry) => string;
  /** Show each chapter's page number. */
  pages?: boolean;
  idPrefix?: string;
  labels?: Partial<BookLabels>;
  className?: string;
}

/** The book's chapters as a list of links. Nothing is drawn for a book with no chapters. */
export function BookOutline({
  book,
  templates,
  href,
  pages = false,
  idPrefix,
  labels,
  className,
}: BookOutlineProps): ReactNode {
  const words = labelsWith(labels);
  const entries = outlineBook(book, templates ? { templates } : {});
  if (entries.length === 0) return null;
  return (
    <nav
      className={['scribo-book-outline', className].filter(Boolean).join(' ')}
      aria-label={words.outline}
    >
      <ol>
        {entries.map((entry) => (
          <li key={placeKey(entry.at)}>
            <a href={href ? href(entry) : `#${chapterId(entry.at, idPrefix)}`}>{entry.title}</a>
            {pages ? (
              <>
                {' '}
                <span className="scribo-book-outline-page">{words.outlinePage(entry.page)}</span>
              </>
            ) : null}
          </li>
        ))}
      </ol>
    </nav>
  );
}
