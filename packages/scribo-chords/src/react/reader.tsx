import {
  annotationText,
  DEFAULT_VIEW,
  isAnnotation,
  type Song,
  type SongLine,
  type SongMeta,
  type ViewSettings,
  viewSong,
} from '@eventuras/scribo-music-core/song';
import { type JSX, useMemo } from 'react';
import { type ChordsLabels, useLabels } from './labels.js';

/** A chord, if any, and the piece of a word that follows it. */
export interface WordPiece {
  chord?: string;
  text: string;
}

/**
 * The segments of a line as words, each word a group of pieces, so that a
 * line never breaks inside a word, even one with a chord in the middle of it.
 */
export function wordGroups(line: SongLine): WordPiece[][] {
  const groups: WordPiece[][] = [];
  let current: WordPiece[] = [];
  const push = (piece: WordPiece) => {
    current.push(piece);
    if (/\s$/.test(piece.text)) {
      groups.push(current);
      current = [];
    }
  };
  for (const segment of line) {
    const words = segment.text.match(/\S+\s*|\s+/g);
    if (!words) {
      push(segment.chord !== undefined ? { chord: segment.chord, text: '' } : { text: '' });
      continue;
    }
    words.forEach((word, index) => {
      push(
        index === 0 && segment.chord !== undefined
          ? { chord: segment.chord, text: word }
          : { text: word }
      );
    });
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

function ReaderLine({ line }: { line: SongLine }): JSX.Element {
  if (line.length === 0) {
    return <div className="scribo-chords-reader-line scribo-chords-reader-gap" />;
  }
  const only = line.length === 1 ? line[0] : undefined;
  if (only?.chord && isAnnotation(only.chord) && only.text === '') {
    return <div className="scribo-chords-reader-annotation">{annotationText(only.chord)}</div>;
  }
  const hasChords = line.some((segment) => segment.chord !== undefined);
  return (
    <div className="scribo-chords-reader-line" data-chords={hasChords || undefined}>
      {wordGroups(line).map((group, wordIndex) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the words of a line have no identity but their place.
        <span className="scribo-chords-reader-word" key={wordIndex}>
          {group.map((piece, pieceIndex) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: as above.
            <span className="scribo-chords-reader-unit" key={pieceIndex}>
              <span
                className="scribo-chords-reader-chord"
                data-annotation={piece.chord && isAnnotation(piece.chord) ? '' : undefined}
              >
                {piece.chord ? annotationText(piece.chord) : ''}
              </span>
              <span className="scribo-chords-reader-text">
                {piece.text === '' ? ' ' : piece.text}
              </span>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

/** The facts under a song's title, as they are shown under view settings. */
export function songFacts(meta: SongMeta, view: ViewSettings, labels: ChordsLabels): string[] {
  const facts: string[] = [];
  if (meta.artist) facts.push(meta.artist);
  if (meta.key) facts.push(labels.key(meta.key));
  if (view.capo > 0) facts.push(labels.capoFret(view.capo));
  if (meta.tempo) facts.push(labels.tempo(meta.tempo));
  if (meta.time) facts.push(meta.time);
  return facts;
}

export interface SongReaderProps {
  song: Song;
  /**
   * The title to show in place of the song's own. For an app that keeps a
   * title of its own beside the document and lets that one win. An empty
   * title shows none.
   */
  title?: string;
  /** How the song is shown. The song itself is never changed. */
  view?: ViewSettings;
  /** Whether the title and the facts under it are drawn. */
  header?: boolean;
  labels?: Partial<ChordsLabels>;
  className?: string;
}

/**
 * Draws a song for reading and playing: each chord above the word it belongs
 * to, in lines that wrap with their chords. It is drawn from the song model
 * and needs no editor.
 */
export function SongReader({
  song,
  title: givenTitle,
  view = DEFAULT_VIEW,
  header = true,
  labels: own,
  className,
}: SongReaderProps): JSX.Element {
  const labels = useLabels(own);
  const shown = useMemo(() => viewSong(song, view), [song, view]);
  const facts = songFacts(shown.meta, view, labels);
  const title = givenTitle ?? shown.title;
  return (
    <article
      className={className ? `scribo-chords-reader ${className}` : 'scribo-chords-reader'}
      aria-label={title || undefined}
    >
      {header && (title || shown.meta.subtitle || facts.length > 0) && (
        <header className="scribo-chords-reader-head">
          {title && <h2>{title}</h2>}
          {shown.meta.subtitle && (
            <p className="scribo-chords-reader-subtitle">{shown.meta.subtitle}</p>
          )}
          {facts.length > 0 && <p className="scribo-chords-reader-facts">{facts.join(' · ')}</p>}
        </header>
      )}
      {shown.sections.map((section, sectionIndex) => (
        <section
          className="scribo-chords-reader-section"
          data-kind={section.kind}
          // biome-ignore lint/suspicious/noArrayIndexKey: sections have no identity but their place.
          key={sectionIndex}
        >
          {(section.label || section.kind === 'chorus') && (
            <h3 className="scribo-chords-reader-label">{section.label ?? labels.chorus}</h3>
          )}
          {section.kind === 'chorus' && section.lines.length === 0 && (
            <p className="scribo-chords-reader-repeat">{labels.chorusRepeats}</p>
          )}
          {section.kind === 'tab' ? (
            <pre className="scribo-chords-reader-tab">
              {section.lines.map((line) => line.map((segment) => segment.text).join('')).join('\n')}
            </pre>
          ) : (
            section.lines.map((line, lineIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: as above.
              <ReaderLine key={lineIndex} line={line} />
            ))
          )}
        </section>
      ))}
    </article>
  );
}
