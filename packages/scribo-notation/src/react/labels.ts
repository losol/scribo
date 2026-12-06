import { createContext, useContext, useMemo } from 'react';
import type { NotationFacts } from '../source.js';

/** A mark on a note, as a screen reader is told it: where it is, and the page's words for it. */
export interface NotationMarkFacts {
  /** The bar the note is in, from 1. */
  bar: number;
  /** The note's place in its bar, from 1; a rest counts as a place. */
  note: number;
  /** The words the page gave the mark. */
  label: string;
  tone: 'right' | 'near' | 'wrong';
}

/**
 * Every word the notation block and `ScoreView` show or read aloud. The
 * defaults are English; give other words through the `labels` of a block or a
 * score or, for every one under it, through {@link NotationLabelsContext}.
 */
export interface NotationLabels {
  /** The name of a notation block. */
  block: string;
  /**
   * The text alternative of a score: what a screen reader is told the picture
   * is. It names the time signature and the number of bars.
   */
  describe: (facts: NotationFacts) => string;
  /** The button that opens a block's source. */
  edit: string;
  /** The name of the field a block's source is edited in. */
  source: string;
  /** The hint under the field. */
  sourceHint: string;
  /** What is shown for a source that does not read, given the parser's message. */
  invalid: (message: string) => string;
  /** One mark of a score, in the list that describes the picture to a screen reader. */
  mark: (mark: NotationMarkFacts) => string;
}

export const DEFAULT_NOTATION_LABELS: NotationLabels = {
  block: 'Music notation',
  describe: ({ time, bars, view }) =>
    `${view === 'staff' ? 'Melody' : 'Rhythm'} in ${time}, ${bars} ${bars === 1 ? 'bar' : 'bars'}`,
  edit: 'Edit',
  source: 'Notation source',
  sourceHint: 'Escape, or leaving the field, shows the music again.',
  invalid: (message) => `This notation does not read: ${message}.`,
  mark: ({ bar, note, label }) => `Bar ${bar}, note ${note}: ${label}.`,
};

/** Labels for every notation block and score below the provider, the blocks of an editor included. */
export const NotationLabelsContext = createContext<Partial<NotationLabels>>({});

/** The labels for a block: the defaults, then the context's, then its own. */
export function useNotationLabels(own?: Partial<NotationLabels>): NotationLabels {
  const context = useContext(NotationLabelsContext);
  return useMemo(() => ({ ...DEFAULT_NOTATION_LABELS, ...context, ...own }), [context, own]);
}
