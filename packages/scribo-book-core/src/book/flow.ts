// The book as a document, with no positions in it: chapters, headings,
// figures and paragraphs in reading order. A reader draws it as one column,
// the page view takes its elements and their order from it, and an agent
// reads it as text.

import { slotOf, templateIndex } from '../templates/builtin.js';
import type { Template } from '../templates/types.js';
import { coverPlaces, type FilledPlace, insidePlaces } from './places.js';
import { oneLine } from './text.js';
import { type AssetId, type Book, type Place, pageOf, placeKey } from './types.js';

export interface FlowPhoto {
  asset: AssetId;
  /** The asset's `alt`: empty for decoration, left out where nobody has said. */
  alt?: string;
}

export type FlowNode =
  /** A place with a `title` slot opens a chapter; what follows, up to the next, belongs to it. */
  | { kind: 'chapter'; id: string; at: Place; title: string; children: FlowNode[] }
  | { kind: 'heading'; markdown: string }
  /** A `body` slot's text: one paragraph or several. */
  | { kind: 'paragraph'; markdown: string }
  | { kind: 'quote'; markdown: string }
  /** One or more photos and the caption a template ties to them. */
  | { kind: 'figure'; photos: FlowPhoto[]; caption?: string }
  /** Where a page ends. */
  | { kind: 'page-break'; page: number };

export interface FlowOptions {
  /** Templates of the app's own, beside the built-in ones. */
  templates?: readonly Template[];
  /** Leave out the marks where pages end. */
  pageBreaks?: boolean;
}

/**
 * The book in reading order: the front cover's pictures, then the inside.
 * The book's own title is not in the tree (it is the document's heading), and
 * neither are the cover's texts, which repeat it, nor the spine and the back.
 */
export function flowBook(book: Book, options: FlowOptions = {}): FlowNode[] {
  const templates = templateIndex(options.templates, book.templates);
  const root: FlowNode[] = [];
  let into = root;

  const front = coverPlaces(book).find(
    ({ place }) => 'cover' in place && (place.cover === 'front' || place.cover === 'sheet')
  );
  if (front) {
    for (const node of nodesOf(book, front, templates)) {
      if (node.kind === 'figure') root.push({ kind: 'figure', photos: node.photos });
    }
  }

  let lastPage = 0;
  for (const filled of insidePlaces(book)) {
    const page = pageOf(book, filled.place) ?? 0;
    if (options.pageBreaks !== false && lastPage > 0 && page > lastPage) {
      into.push({ kind: 'page-break', page: lastPage });
    }
    lastPage = Math.max(lastPage, 'spread' in filled.place && !filled.place.side ? page + 1 : page);
    for (const node of nodesOf(book, filled, templates)) {
      if (node.kind === 'chapter') {
        root.push(node);
        into = node.children;
      } else {
        into.push(node);
      }
    }
  }
  return root;
}

export interface OutlineEntry {
  title: string;
  at: Place;
  /** The page the chapter opens on. */
  page: number;
}

/** The book's chapters, for a table of contents. */
export function outlineBook(book: Book, options: FlowOptions = {}): OutlineEntry[] {
  return flowBook(book, { ...options, pageBreaks: false }).flatMap((node) =>
    node.kind === 'chapter'
      ? [{ title: node.title, at: node.at, page: pageOf(book, node.at) ?? 1 }]
      : []
  );
}

/** The nodes of one place, in the reading order of its template. */
function nodesOf(book: Book, filled: FilledPlace, templates: Map<string, Template>): FlowNode[] {
  const template = templates.get(filled.template);
  if (!template) return [];
  const nodes: FlowNode[] = [];
  const inFigure = new Set<string>();
  const photoOf = (name: string): FlowPhoto | undefined => {
    const content = filled.slots[name];
    if (content?.kind !== 'photo') return undefined;
    const alt = book.assets[content.asset]?.alt;
    return { asset: content.asset, ...(alt !== undefined ? { alt } : {}) };
  };

  for (const spec of template.slots) {
    const content = filled.slots[spec.name];
    if (spec.kind === 'photo') {
      if (inFigure.has(spec.name)) continue;
      const photo = photoOf(spec.name);
      if (!photo) continue;
      // A caption that names this photo makes one figure of all it names.
      const captionSpec = template.slots.find(
        (other) => other.kind === 'text' && other.captionOf?.includes(spec.name)
      );
      const group = captionSpec?.captionOf ?? [spec.name];
      const photos = group.flatMap((name) => {
        if (!slotOf(template, name)) return [];
        inFigure.add(name);
        const one = photoOf(name);
        return one ? [one] : [];
      });
      const caption = captionSpec ? filled.slots[captionSpec.name] : undefined;
      nodes.push({
        kind: 'figure',
        photos,
        ...(caption?.kind === 'text' && caption.markdown.trim()
          ? { caption: caption.markdown }
          : {}),
      });
      continue;
    }
    if (content?.kind !== 'text' || !content.markdown.trim()) continue;
    // A caption is drawn with its figure. One whose photos are all missing is left out.
    if (spec.captionOf) continue;
    const role = spec.role ?? 'body';
    if (role === 'title') {
      nodes.push({
        kind: 'chapter',
        id: placeKey(filled.place),
        at: filled.place,
        title: oneLine(content.markdown),
        children: [],
      });
    } else if (role === 'heading') nodes.push({ kind: 'heading', markdown: content.markdown });
    else if (role === 'quote') nodes.push({ kind: 'quote', markdown: content.markdown });
    else nodes.push({ kind: 'paragraph', markdown: content.markdown });
  }
  return nodes;
}
