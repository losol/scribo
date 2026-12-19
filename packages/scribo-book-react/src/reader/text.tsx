import { readText, type TextParagraph, type TextRun } from '@eventuras/scribo-book-core/book';
import type { ReactNode } from 'react';

/**
 * The addresses a link in a book may lead to: the web, mail, and a place on
 * the same site. Anything else (a script, a file) is drawn as its text.
 */
const SAFE_LINK = /^(?:https?:\/\/|mailto:|\/(?!\/)|#|\.{0,2}\/)/i;

function run(piece: TextRun, key: number): ReactNode {
  if ('break' in piece) return <br key={key} />;
  let node: ReactNode = piece.text;
  if (piece.code) node = <code>{node}</code>;
  if (piece.italic) node = <em>{node}</em>;
  if (piece.bold) node = <strong>{node}</strong>;
  if (piece.href && SAFE_LINK.test(piece.href)) node = <a href={piece.href}>{node}</a>;
  return <span key={key}>{node}</span>;
}

/** One paragraph's runs, for inside an element. */
export function Runs({ paragraph }: { paragraph: TextParagraph }): ReactNode {
  return paragraph.runs.map(run);
}

/**
 * A text for an element that holds no paragraphs (a heading, a caption): its
 * paragraphs one after the other, parted by line breaks.
 */
export function Inline({ markdown }: { markdown: string }): ReactNode {
  return readText(markdown).map((paragraph, index) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs of one text, never reordered
    <span key={index}>
      {index > 0 ? <br /> : null}
      <Runs paragraph={paragraph} />
    </span>
  ));
}

/** A text as paragraphs. */
export function Paragraphs({
  markdown,
  className,
  spaced,
}: {
  markdown: string;
  className?: string;
  /** On a page: no margins of the site's, and half a line between paragraphs. */
  spaced?: boolean;
}): ReactNode {
  return readText(markdown).map((paragraph, index) => (
    <p
      // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs of one text, never reordered
      key={index}
      className={className}
      style={spaced ? { margin: index > 0 ? '0.5em 0 0' : 0 } : undefined}
    >
      <Runs paragraph={paragraph} />
    </p>
  ));
}
