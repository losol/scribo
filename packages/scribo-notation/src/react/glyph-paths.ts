// The glyphs of written music that aren't simple lines, drawn by hand for
// Civitas (Losvik) as SVG paths (as the clefs are, ./clef-paths.ts): not from
// a music font or another project. In staff units, the lines 10 apart, each
// drawn round (0, 0): a head round its middle, a rest round the y the layout
// gives it (`restY` of a view in scribo-music-core's score/views.ts), a flag from the end of
// its stem, an accidental round the line or space of its note.

/** A note head's ellipse, tilted a little up to the right, as written heads are. */
export const HEAD_TILT = -20;

/** A whole note's head: an open oval with its hole tilted, one path, so a line behind it shows through. */
export function wholeHeadPath(cx: number, cy: number, rx = 7.6, ry = 5): string {
  const hole = { rx: 3.1, ry: 4.3, tilt: -28 };
  const angle = (hole.tilt * Math.PI) / 180;
  const dx = hole.rx * Math.cos(angle);
  const dy = hole.rx * Math.sin(angle);
  const f = (n: number) => n.toFixed(2);
  return (
    `M ${f(cx - rx)} ${f(cy)} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z ` +
    `M ${f(cx + dx)} ${f(cy + dy)} A ${hole.rx} ${hole.ry} ${hole.tilt} 1 0 ${f(cx - dx)} ${f(cy - dy)} ` +
    `A ${hole.rx} ${hole.ry} ${hole.tilt} 1 0 ${f(cx + dx)} ${f(cy + dy)} Z`
  );
}

/** A half note's head, before its tilt (HEAD_TILT, drawn turned): an oval with a narrow hole along it, one path. */
export function halfHeadPath(cx: number, cy: number, rx: number, ry: number): string {
  const f = (n: number) => n.toFixed(2);
  const hx = rx * 0.8;
  const hy = ry * 0.4;
  return (
    `M ${f(cx - rx)} ${f(cy)} a ${rx} ${ry} 0 1 0 ${f(2 * rx)} 0 a ${rx} ${ry} 0 1 0 ${f(-2 * rx)} 0 Z ` +
    `M ${f(cx - hx)} ${f(cy)} a ${hx} ${hy} 0 1 0 ${f(2 * hx)} 0 a ${hx} ${hy} 0 1 0 ${f(-2 * hx)} 0 Z`
  );
}

/** The stroke the rests and accidentals are drawn with. */
export const GLYPH_STROKE = 2.4;

/**
 * Rests, by their value (the denominator: 1 whole, 2 half, 4 quarter, 8
 * eighth, 16 sixteenth). A whole rest is a block hanging from its line, a half
 * rest a block sitting on it; the others are strokes (and balls) round it.
 */
export const RESTS: Readonly<
  Record<
    number,
    { fill?: string; stroke?: string; dots?: readonly { x: number; y: number; r: number }[] }
  >
> = {
  1: { fill: 'M -6 0 H 6 V 5.5 H -6 Z' },
  2: { fill: 'M -6 -5.5 H 6 V 0 H -6 Z' },
  // A zigzag down from the second space, and a hook at its foot.
  4: {
    stroke:
      'M -2.6 -14 L 3.6 -6.4 C 0.4 -3.6 -1.8 -0.8 2.2 3.6 L 3.4 5.2 C 0.2 3.2 -3.8 5.4 -1 11.5',
  },
  // A ball and a stroke falling from it to the left.
  8: {
    stroke: 'M -3.2 -4.2 C -1 -2.4 2.4 -3 4.2 -6.4 L -0.8 9',
    dots: [{ x: -3.4, y: -5.6, r: 2.7 }],
  },
  16: {
    stroke: 'M -3.2 -4.2 C -1 -2.4 2.4 -3 4.2 -6.4 L -2.6 15 M -5.2 4.8 C -3 6.6 0.4 6 2.2 2.6',
    dots: [
      { x: -3.4, y: -5.6, r: 2.7 },
      { x: -5.4, y: 3.4, r: 2.7 },
    ],
  },
};

/** A flag from a stem's end, going down from an up stem (flip it for a down stem); a sixteenth has a second one 7 nearer the head. */
export const FLAG_PATH = 'M 0 0 C 0.6 5.4 9.6 8.6 7.6 18.4 C 7 13.4 4 10.6 0 9.6 Z';
export const FLAG_GAP = 7;

/**
 * Accidentals, by their sign: a sharp, a flat, a natural, a double sharp and a
 * double flat; round the note's line or space. A double sharp is a small
 * cross with square ends, as wide as a sharp; a double flat is two flats, its
 * second to the left of where a single flat sits, in the room the layout
 * keeps for it.
 */
export const ACCIDENTALS: Readonly<Record<number, { stroke: string; fill?: string }>> = {
  1: {
    stroke: 'M -1.8 -10 V 9 M 1.8 -9 V 10',
    fill: 'M -4.2 -3 L 4.2 -5.6 V -3.4 L -4.2 -0.8 Z M -4.2 3.4 L 4.2 0.8 V 3 L -4.2 5.6 Z',
  },
  [-1]: { stroke: 'M -2.6 -13 V 4.6 C 1.4 1.6 5.8 -0.2 3.6 -3 C 2 -5 -0.6 -3.6 -2.6 -1.2' },
  0: { stroke: 'M -2.2 -10 V 4 L 2.2 2.4 M 2.2 -4 V 10 M -2.2 -2.4 L 2.2 -4' },
  2: {
    stroke: 'M -2.4 -2.4 L 2.4 2.4 M -2.4 2.4 L 2.4 -2.4',
    fill: 'M -4.4 -4.4 H -1.6 V -1.6 H -4.4 Z M 1.6 -4.4 H 4.4 V -1.6 H 1.6 Z M -4.4 1.6 H -1.6 V 4.4 H -4.4 Z M 1.6 1.6 H 4.4 V 4.4 H 1.6 Z',
  },
  [-2]: {
    stroke:
      'M -2.6 -13 V 4.6 C 1.4 1.6 5.8 -0.2 3.6 -3 C 2 -5 -0.6 -3.6 -2.6 -1.2 M -10.2 -13 V 4.6 C -6.2 1.6 -1.8 -0.2 -4 -3 C -5.6 -5 -8.2 -3.6 -10.2 -1.2',
  },
};
