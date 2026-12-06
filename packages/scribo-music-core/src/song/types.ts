/** What a section of a song is. `other` is text outside any named section. */
export type SectionKind = 'verse' | 'chorus' | 'bridge' | 'tab' | 'other';

/**
 * How the note between A and C is written.
 *
 * - `english`: B is B natural and Bb is B flat.
 * - `nordic`: H is B natural and B is B flat.
 * - `mixed`: H is B natural and Bb is B flat, the common habit in Norway.
 */
export type Notation = 'english' | 'nordic' | 'mixed';

export interface SongMeta {
  artist?: string;
  subtitle?: string;
  /** The key the stored chords are in, in English names: `G`, `Am`, `Bb`. */
  key?: string;
  capo?: number;
  tempo?: number;
  /** The time signature, such as `4/4`. */
  time?: string;
  /** Unknown ChordPro directives, kept so they can be written back. */
  extra?: [name: string, value: string][];
}

/** A chord and the text that follows it. */
export interface Segment {
  /**
   * The chord, as stored: English names, sounding pitch. A leading `*` marks
   * an annotation (`*Slowly`), which is shown as text and never transposed.
   */
  chord?: string;
  text: string;
}

/** One line of a song. `[]` is an empty line. */
export type SongLine = Segment[];

export interface SongSection {
  kind: SectionKind;
  /** The heading, such as `Verse 1`. */
  label?: string;
  lines: SongLine[];
}

export interface Song {
  title: string;
  meta: SongMeta;
  sections: SongSection[];
}

/**
 * How a song is shown. View settings are never written to the song: the same
 * stored song is shown transposed, with a capo or in another notation.
 */
export interface ViewSettings {
  /** Semitones the song is moved, up or down. */
  transpose: number;
  /** The fret the capo is on. The shown chords are the shapes to play. */
  capo: number;
  notation: Notation;
}

export const DEFAULT_VIEW: ViewSettings = { transpose: 0, capo: 0, notation: 'mixed' };
