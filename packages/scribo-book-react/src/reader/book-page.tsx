import {
  type Book,
  type Box,
  placeKey,
  type SlotRef,
  type TextStyle,
} from '@eventuras/scribo-book-core/book';
import type {
  CoverLayout,
  Item,
  PageLayout,
  PhotoItem,
  TextItem,
} from '@eventuras/scribo-book-core/layout';
import { type CSSProperties, createElement, type ReactNode } from 'react';
import { type ImageUrl, imageSources } from './images.js';
import { type BookLabels, labelsWith } from './labels.js';
import { Inline, Paragraphs } from './text.js';

const MM_PER_POINT = 25.4 / 72;
const percent = (part: number, whole: number) => `${+((part / whole) * 100).toFixed(4)}%`;
const level = (value: number) => `h${Math.min(6, Math.max(1, Math.round(value)))}`;

/** A slot as one string: the same for the two halves of a photo across a fold. */
export const slotKey = (at: SlotRef) => `${placeKey(at)}#${at.slot}`;

/** A box of the layout as a place inside its frame, in fractions of the frame. */
function placed(box: Box, frame: Box): CSSProperties {
  return {
    position: 'absolute',
    left: percent(box.x - frame.x, frame.width),
    top: percent(box.y - frame.y, frame.height),
    width: percent(box.width, frame.width),
    height: percent(box.height, frame.height),
  };
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

interface FrameProps {
  book: Book;
  /** The part of the layout that is shown, in the layout's millimetres. */
  frame: Box;
  items: readonly Item[];
  imageUrl: ImageUrl;
  /** The level of a `title` text; a `heading` text is one below it. */
  headingLevel: number;
  /** How wide the frame is drawn, as a CSS length, for the photos' `sizes`. */
  drawnWidth: string;
  /** Slots drawn before this frame in the same view: their photos are not named again. */
  continued?: ReadonlySet<string>;
}

/** The items of a page or a cover panel, each in its place. The parent is the frame. */
function Items({
  book,
  frame,
  items,
  imageUrl,
  headingLevel,
  drawnWidth,
  continued,
}: FrameProps): ReactNode {
  const photo = (item: PhotoItem) => {
    const asset = book.assets[item.asset];
    if (!asset) return null;
    const sources = imageSources(asset, imageUrl);
    const again = continued?.has(slotKey(item.at)) ?? false;
    return (
      <div
        key={`photo:${slotKey(item.at)}`}
        className="scribo-book-photo"
        data-slot={item.at.slot}
        style={{ ...placed(item.clip, frame), overflow: 'hidden' }}
      >
        <img
          src={sources.src}
          srcSet={sources.srcSet}
          // The whole photo's width, which may be more than what shows of it.
          sizes={`calc(${drawnWidth} * ${+(item.image.width / frame.width).toFixed(4)})`}
          alt={again ? '' : (item.alt ?? '')}
          decoding="async"
          draggable={false}
          style={{ ...placed(item.image, item.clip), maxWidth: 'none', display: 'block' }}
        />
      </div>
    );
  };

  const text = (item: TextItem) => {
    const style: TextStyle | undefined = book.theme.text[item.style] ?? book.theme.text[item.role];
    const asked = style ? (typeof style.size === 'number' ? style.size : style.size.max) : 11;
    // A turned text is one line down a spine, never larger than the spine takes.
    const points = item.turn ? Math.min(asked, (item.box.width * 0.7) / MM_PER_POINT) : asked;
    const css: CSSProperties = {
      ...placed(item.box, frame),
      margin: 0,
      padding: 0,
      overflow: 'hidden',
      fontFamily: `"${book.theme.fonts[style?.font ?? 'body']}", ${
        style?.font === 'display' ? 'serif' : 'sans-serif'
      }`,
      // Points on paper, as a share of the frame's width: the text scales with the page.
      fontSize: `${+(((points * MM_PER_POINT) / frame.width) * 100).toFixed(4)}cqw`,
      fontWeight: style?.weight === 'bold' ? 700 : 400,
      lineHeight: style?.lineHeight ?? 1.4,
      textAlign: style?.align ?? 'start',
      ...(item.turn
        ? {
            writingMode: 'vertical-rl',
            whiteSpace: 'nowrap',
            textAlign: 'center',
            // The line is as tall as the spine is wide, so the text sits in its middle.
            lineHeight: `${+((item.box.width / frame.width) * 100).toFixed(4)}cqw`,
            ...(item.turn === -90 ? { transform: 'rotate(180deg)' } : {}),
          }
        : {}),
    };
    const props = {
      key: `text:${slotKey(item.at)}`,
      className: `scribo-book-text scribo-book-text-${item.role}`,
      'data-slot': item.at.slot,
      style: css,
    };
    switch (item.role) {
      case 'title':
        return createElement(level(headingLevel), props, <Inline markdown={item.markdown} />);
      case 'heading':
        return createElement(level(headingLevel + 1), props, <Inline markdown={item.markdown} />);
      case 'quote':
        return createElement(
          'blockquote',
          props,
          <Paragraphs markdown={item.markdown} spaced={true} />
        );
      case 'caption':
        return createElement(
          item.figure ? 'figcaption' : 'p',
          props,
          <Inline markdown={item.markdown} />
        );
      default:
        return createElement('div', props, <Paragraphs markdown={item.markdown} spaced={true} />);
    }
  };

  const one = (item: Item) => (item.kind === 'photo' ? photo(item) : text(item));

  const drawn = new Set<string>();
  return items.map((item) => {
    if (!item.figure) return one(item);
    if (drawn.has(item.figure)) return null;
    drawn.add(item.figure);
    // A figure is its photos and their caption. It covers the frame, and its
    // parts take their own places in it.
    return (
      <figure
        key={`figure:${item.figure}`}
        className="scribo-book-figure"
        style={{ position: 'absolute', inset: 0, margin: 0 }}
      >
        {items.filter((other) => other.figure === item.figure).map(one)}
      </figure>
    );
  });
}

/** The paper: a frame of the book's proportions and colours, scaled to the width it is given. */
function paper(book: Book, frame: Box): CSSProperties {
  return {
    position: 'relative',
    overflow: 'hidden',
    aspectRatio: `${frame.width} / ${frame.height}`,
    // The text inside is sized in shares of this width.
    containerType: 'inline-size',
    background: book.theme.background,
    color: book.theme.ink,
    flex: '1 1 0',
    minWidth: 0,
  };
}

interface Shared {
  book: Book;
  imageUrl: ImageUrl;
  /** The level of a `title` text on the page. 2 when not said. */
  headingLevel?: number;
  /** How wide the page is drawn, as a CSS length, for the photos' `sizes`. `100vw` when not said. */
  drawnWidth?: string;
  labels?: Partial<BookLabels>;
  className?: string;
}

export interface BookPageProps extends Shared {
  page: PageLayout;
  /** Slots already drawn on the facing page: a photo across the fold is named once. */
  continued?: ReadonlySet<string>;
}

/**
 * One page of a layout, as wide as its parent lets it be. The page looks as
 * printed: its colours and faces are the book's theme, not the site's.
 */
export function BookPage({
  book,
  page,
  imageUrl,
  headingLevel = 2,
  drawnWidth = '100vw',
  continued,
  labels,
  className,
}: BookPageProps): ReactNode {
  const words = labelsWith(labels);
  return (
    <section
      className={['scribo-book-page', className].filter(Boolean).join(' ')}
      data-page={page.number}
      data-side={page.side}
      aria-label={words.page(page.number)}
      style={paper(book, page.trim)}
    >
      <Items
        book={book}
        frame={page.trim}
        items={page.items}
        imageUrl={imageUrl}
        headingLevel={headingLevel}
        drawnWidth={drawnWidth}
        {...(continued ? { continued } : {})}
      />
    </section>
  );
}

export interface BookCoverProps extends Shared {
  cover: CoverLayout;
  /** The front or the back alone, or the whole sheet laid flat. */
  panel: 'front' | 'back' | 'sheet';
}

/**
 * The cover, or one panel of it: a clip of the one sheet that is the cover.
 * The spine is drawn only on the whole sheet.
 */
export function BookCover({
  book,
  cover,
  panel,
  imageUrl,
  headingLevel = 2,
  drawnWidth = '100vw',
  labels,
  className,
}: BookCoverProps): ReactNode {
  const words = labelsWith(labels);
  const frame = panel === 'sheet' ? cover.trim : cover[panel];
  const items = cover.items.filter((item) =>
    overlaps(item.kind === 'photo' ? item.clip : item.box, frame)
  );
  return (
    <section
      className={['scribo-book-cover', className].filter(Boolean).join(' ')}
      data-panel={panel}
      aria-label={
        panel === 'front' ? words.frontCover : panel === 'back' ? words.backCover : words.coverSheet
      }
      style={paper(book, frame)}
    >
      <Items
        book={book}
        frame={frame}
        items={items}
        imageUrl={imageUrl}
        headingLevel={headingLevel}
        drawnWidth={drawnWidth}
      />
    </section>
  );
}
