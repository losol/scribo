// The clefs, drawn by hand for Civitas (Losvik) as plain SVG paths: one line
// of even width each, with round ends, nothing taken from a font or another
// work. In staff units: the staff's lines are 10 apart, the top line at y = 0
// and the bottom line at y = 40, and each clef is drawn round x = 0.

/** The stroke both clefs are drawn with. */
export const CLEF_STROKE = 3;

/**
 * The G clef: from the curl round the G line (y = 30), out round the bowl
 * between the bottom line and the middle, up through the staff to the loop
 * over it, and down the stem to the hook under the staff.
 */
export const TREBLE_CLEF = {
  line:
    'M -1 33.8 C -5 33.5 -5.8 26.6 -0.5 25.4 C 5.5 24 10 28.5 9.6 33.5 C 9.2 38.5 4.8 41.2 0 41.2 ' +
    'C -7 41.2 -11.6 36 -11 29.5 C -10 19 3.5 12 5.6 0 C 7 -9 4.2 -16.5 1.2 -16.5 ' +
    'C -2 -16.5 -3.3 -9 -2.7 -2 C -1 12 2.6 34 3.7 46 C 4.4 54 -3 56.8 -6.2 52.3',
  /** The ball the hook ends in. */
  dots: [{ x: -5.1, y: 51.2, r: 2.9 }],
} as const;

/**
 * The F clef: from the ball on the F line (y = 10), over the top line and
 * down in a sweep to the left; its two dots sit either side of the F line.
 */
export const BASS_CLEF = {
  line: 'M -8.3 11 C -8.5 3 -3 -0.5 2 -0.5 C 8 -0.5 11 4.5 11 11 C 11 22 2 31 -9 37',
  dots: [
    { x: -5.6, y: 11.3, r: 3.3 },
    { x: 16.5, y: 5, r: 1.9 },
    { x: 16.5, y: 15, r: 1.9 },
  ],
} as const;
