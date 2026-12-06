import {
  BEAM,
  type Glyph,
  HEAD,
  type Layout,
  layoutPart,
  lineWidth,
  type Part,
  playheadAt,
  type ViewKind,
  WHOLE_HEAD,
} from '@eventuras/scribo-music-core/score';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { BASS_CLEF, CLEF_STROKE, TREBLE_CLEF } from './clef-paths.js';
import {
  ACCIDENTALS,
  FLAG_GAP,
  FLAG_PATH,
  GLYPH_STROKE,
  HEAD_TILT,
  halfHeadPath,
  RESTS,
  wholeHeadPath,
} from './glyph-paths.js';
import { type NotationLabels, useNotationLabels } from './labels.js';

// A score drawn: scribo-music-core's score engine lays it out (a score, a view and a width in, glyphs
// out), and this draws each glyph as SVG with the hand-drawn paths of
// ./glyph-paths.ts and ./clef-paths.ts. Nothing is decided here about where
// things go; a native app can draw the same layout with react-native-svg.
//
// What a page adds on top, as props: a mark on each note judged (a colour and
// a sign, never the colour alone), the note sounding now lit, the current note
// marked (where motion is not wanted), and a playhead that glides with a clock.
//
// No colour is set here. Everything is drawn in `currentColor`, the colour of
// the text around the score unless `--scribo-notation-ink` says otherwise, and
// the marks, the rings and the playhead take theirs from the CSS variables in
// ../style.css. See the package README.

/** How a note was judged, as a page wants it shown: its tone, a sign under or over it, and words for a screen reader. */
export interface NoteMark {
  tone: 'right' | 'near' | 'wrong';
  sign: string;
  label: string;
}

export interface ScoreViewProps {
  part: Part;
  view: ViewKind;
  /** What a screen reader is told the picture is. */
  label: string;
  /** Marks on events, by their index in the part. */
  marks?: ReadonlyMap<number, NoteMark>;
  /** Events sounding now, such as the notes of a tune being played to the reader: lit with a ring. */
  lit?: ReadonlySet<number>;
  /** The event to show as the current one, with a ring and an arrow over it, where no playhead glides. */
  current?: number | null;
  /** Where the music is, read every frame (whole notes from the first beat), or null while it isn't playing: the playhead follows it. */
  clock?: (() => number | null) | null;
  /** Pixels per staff unit (a space between two lines is 10 units). */
  scale?: number;
  /** The notes alone, with no time signature or bar lines: a symbol shown by itself. */
  bare?: boolean;
  /**
   * Put `bars` bars a line, drawn smaller than `scale` where need be to fit
   * the box but never under `min`; where they don't fit at that, the box is
   * filled as without it. A wide sheet uses it to put a short tune on one
   * line, so the tune and what it is played on are seen together.
   */
  fit?: { bars: number; min: number };
  className?: string;
  /** Words for the marks, as a screen reader is told them; else the labels context's, else English. */
  labels?: Partial<NotationLabels>;
}

/** The scale, the width in staff units and the bars a line a part is laid out with in a box (see `fit`). */
function fittedSize(
  part: Part,
  view: ViewKind,
  bare: boolean,
  boxWidth: number | null,
  largest: number,
  fitBars = 0,
  min = largest
): { scale: number; width: number; maxBars: number | undefined } {
  const box = boxWidth ?? DEFAULT_WIDTH * largest;
  if (fitBars >= 1) {
    const need = lineWidth(part, { view, bars: fitBars, bare });
    const scale = Math.min(largest, box / need);
    if (scale >= min)
      return { scale, width: Math.max(need, Math.floor(box / scale)), maxBars: fitBars };
  }
  return { scale: largest, width: Math.max(200, Math.floor(box / largest)), maxBars: undefined };
}

/** The width laid out to before the box is measured (the server, a test): a desktop's. */
const DEFAULT_WIDTH = 640;

export function ScoreView({
  part,
  view,
  label,
  marks,
  lit,
  current = null,
  clock = null,
  scale: largest = 1.5,
  bare = false,
  fit,
  className = '',
  labels,
}: ScoreViewProps) {
  const words = useNotationLabels(labels);
  const marksId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setBoxWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Laid out to the box's width in staff units, so a phone gets fewer bars a line, not smaller notes;
  // with `fit`, the notes are drawn as large as lets that many bars share a line.
  const fitBars = fit?.bars ?? 0;
  const fitMin = fit?.min ?? largest;
  const { scale, width, maxBars } = useMemo(
    () => fittedSize(part, view, bare, boxWidth, largest, fitBars, fitMin),
    [part, view, bare, boxWidth, largest, fitBars, fitMin]
  );
  const layout = useMemo(
    () => layoutPart(part, { view, width, bare, maxBars }),
    [part, view, width, bare, maxBars]
  );

  const playhead = useRef<SVGLineElement>(null);
  useEffect(() => {
    const line = playhead.current;
    if (!clock || !line) return;
    let frame = 0;
    const draw = () => {
      const at = clock();
      if (at === null) line.setAttribute('visibility', 'hidden');
      else {
        const where = playheadAt(layout, at);
        const system = layout.systems[where.system]!;
        line.setAttribute('x1', String(where.x));
        line.setAttribute('x2', String(where.x));
        line.setAttribute('y1', String(view === 'rhythm' ? system.y : system.y - 10));
        line.setAttribute('y2', String(view === 'rhythm' ? system.y + 40 : system.y + 50));
        line.setAttribute('visibility', 'visible');
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [clock, layout, view]);

  const byEvent = groupByEvent(layout);
  // A picture's children are not read aloud, a sign's title among them: the
  // marks are told in a list beside it, which the picture names as its
  // description, each with its bar and its place in the bar.
  const firstOfBar = new Map<number, number>();
  for (const event of layout.events)
    if (!firstOfBar.has(event.measure)) firstOfBar.set(event.measure, event.index);
  const marked = layout.events.flatMap((event) => {
    const mark = marks?.get(event.index);
    if (!mark) return [];
    const note = event.index - (firstOfBar.get(event.measure) ?? event.index) + 1;
    return [
      {
        index: event.index,
        text: words.mark({ bar: event.measure + 1, note, label: mark.label, tone: mark.tone }),
      },
    ];
  });
  return (
    <div
      ref={box}
      className={className ? `scribo-notation-score ${className}` : 'scribo-notation-score'}
      data-testid="score-view"
      data-view={view}
    >
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width="100%"
        role="img"
        aria-label={label}
        aria-describedby={marked.length > 0 ? marksId : undefined}
        className="scribo-notation-svg"
        style={{ display: 'block', height: 'auto', maxHeight: `${layout.height * scale}px` }}
      >
        {layout.glyphs
          .filter((g) => !('event' in g) && g.kind !== 'beam')
          .map((glyph, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a glyph of the layout has no identity but its place.
            <GlyphShape key={`s${index}`} glyph={glyph} />
          ))}
        {layout.events.map((event) => {
          const mark = marks?.get(event.index);
          const ring = lit?.has(event.index) || current === event.index;
          const system = layout.systems[event.system]!;
          const signY = view === 'rhythm' ? system.y + 46 : system.y - 18;
          return (
            <g
              key={event.index}
              data-event={event.index}
              data-kind={event.kind}
              data-mark={mark?.tone}
              data-lit={lit?.has(event.index) ? '' : undefined}
              data-current={current === event.index ? '' : undefined}
            >
              {ring ? (
                <ellipse
                  cx={event.x}
                  cy={event.y}
                  rx={12}
                  ry={12}
                  fill="currentColor"
                  opacity={0.2}
                  className="scribo-notation-ring"
                  data-ring
                />
              ) : null}
              {current === event.index ? (
                <path
                  d={`M ${event.x - 5} ${system.y - 26} L ${event.x + 5} ${system.y - 26} L ${event.x} ${system.y - 19} Z`}
                  fill="currentColor"
                  className="scribo-notation-current-arrow"
                  data-current-arrow
                />
              ) : null}
              {byEvent.get(event.index)?.map((glyph, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                <GlyphShape key={index} glyph={glyph} />
              ))}
              {mark ? (
                <text
                  x={event.x}
                  y={signY}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={800}
                  fill="currentColor"
                  className="scribo-notation-sign"
                  data-sign
                >
                  {mark.sign}
                  <title>{mark.label}</title>
                </text>
              ) : null}
            </g>
          );
        })}
        {layout.glyphs
          .filter((g): g is Extract<Glyph, { kind: 'beam' }> => g.kind === 'beam')
          .map((glyph, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: as above.
            <GlyphShape key={`b${index}`} glyph={glyph} />
          ))}
        {clock ? (
          <line
            ref={playhead}
            visibility="hidden"
            stroke="currentColor"
            className="scribo-notation-playhead"
            strokeWidth={2}
            strokeLinecap="round"
            data-testid="playhead"
          />
        ) : null}
      </svg>
      {marked.length > 0 ? (
        <ul id={marksId} className="scribo-notation-marks">
          {marked.map((one) => (
            <li key={one.index}>{one.text}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function groupByEvent(layout: Layout): Map<number, Glyph[]> {
  const map = new Map<number, Glyph[]>();
  for (const glyph of layout.glyphs) {
    if (!('event' in glyph) || glyph.event === undefined) continue;
    const list = map.get(glyph.event) ?? [];
    list.push(glyph);
    map.set(glyph.event, list);
  }
  return map;
}

/** One glyph as SVG, in the text's colour (or a mark's), so it follows the theme. */
export function GlyphShape({ glyph }: { glyph: Glyph }) {
  switch (glyph.kind) {
    case 'lines':
      return (
        <g stroke="currentColor" strokeWidth={1} data-glyph="lines">
          {glyph.ys.map((y) => (
            <line key={y} x1={glyph.x1} x2={glyph.x2} y1={y} y2={y} />
          ))}
        </g>
      );
    case 'clef': {
      const paths = glyph.clef === 'treble' ? TREBLE_CLEF : BASS_CLEF;
      return (
        <g transform={`translate(${glyph.x} ${glyph.y})`} data-glyph="clef" data-clef={glyph.clef}>
          <path
            d={paths.line}
            fill="none"
            stroke="currentColor"
            strokeWidth={CLEF_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {paths.dots.map((dot) => (
            <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={dot.r} fill="currentColor" />
          ))}
        </g>
      );
    }
    case 'time':
      return (
        <g
          fill="currentColor"
          fontSize={22}
          fontWeight={900}
          textAnchor="middle"
          className="scribo-notation-time"
          data-glyph="time"
          aria-hidden
        >
          <text x={glyph.x} y={glyph.y1} dominantBaseline="central">
            {glyph.beats}
          </text>
          <text x={glyph.x} y={glyph.y2} dominantBaseline="central">
            {glyph.beatValue}
          </text>
        </g>
      );
    case 'barline':
      return glyph.style === 'final' ? (
        <g data-glyph="barline" data-style="final">
          <line
            x1={glyph.x - 6}
            x2={glyph.x - 6}
            y1={glyph.y1}
            y2={glyph.y2}
            stroke="currentColor"
            strokeWidth={1.2}
          />
          <rect
            x={glyph.x - 3.5}
            y={glyph.y1}
            width={3.5}
            height={glyph.y2 - glyph.y1}
            fill="currentColor"
          />
        </g>
      ) : (
        <line
          x1={glyph.x}
          x2={glyph.x}
          y1={glyph.y1}
          y2={glyph.y2}
          stroke="currentColor"
          strokeWidth={1.2}
          data-glyph="barline"
        />
      );
    case 'head':
      if (glyph.shape === 'whole')
        return (
          <path
            d={wholeHeadPath(glyph.x, glyph.y, WHOLE_HEAD.rx, WHOLE_HEAD.ry)}
            fill="currentColor"
            fillRule="evenodd"
            data-glyph="head"
            data-shape="whole"
          />
        );
      return (
        <g
          transform={`rotate(${HEAD_TILT} ${glyph.x} ${glyph.y})`}
          data-glyph="head"
          data-shape={glyph.shape}
        >
          {glyph.shape === 'half' ? (
            <path
              d={halfHeadPath(glyph.x, glyph.y, HEAD.rx, HEAD.ry)}
              fill="currentColor"
              fillRule="evenodd"
            />
          ) : (
            <ellipse cx={glyph.x} cy={glyph.y} rx={HEAD.rx} ry={HEAD.ry} fill="currentColor" />
          )}
        </g>
      );
    case 'ledger':
      return (
        <line
          x1={glyph.x1}
          x2={glyph.x2}
          y1={glyph.y}
          y2={glyph.y}
          stroke="currentColor"
          strokeWidth={1.2}
          data-glyph="ledger"
        />
      );
    case 'stem':
      return (
        <line
          x1={glyph.x}
          x2={glyph.x}
          y1={glyph.y1}
          y2={glyph.y2}
          stroke="currentColor"
          strokeWidth={1.3}
          data-glyph="stem"
        />
      );
    case 'flag':
      return (
        <g
          transform={`translate(${glyph.x} ${glyph.y}) scale(1 ${glyph.up ? 1 : -1})`}
          data-glyph="flag"
        >
          {Array.from({ length: glyph.count }, (_, i) => (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: the flags of a stem have no identity but their order.
              key={i}
              d={FLAG_PATH}
              transform={`translate(0 ${i * FLAG_GAP})`}
              fill="currentColor"
            />
          ))}
        </g>
      );
    case 'beam':
      return (
        <g fill="currentColor" data-glyph="beam" data-events={glyph.events.join(' ')}>
          {Array.from({ length: glyph.count }, (_, i) => {
            const y = glyph.up ? glyph.y + i * BEAM.gap : glyph.y - i * BEAM.gap - BEAM.thickness;
            return (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: the beams of a group have no identity but their order.
                key={i}
                x={glyph.x1 - 0.65}
                y={y}
                width={glyph.x2 - glyph.x1 + 1.3}
                height={BEAM.thickness}
              />
            );
          })}
        </g>
      );
    case 'dot':
      return <circle cx={glyph.x} cy={glyph.y} r={1.9} fill="currentColor" data-glyph="dot" />;
    case 'rest': {
      const rest = RESTS[glyph.base]!;
      return (
        <g transform={`translate(${glyph.x} ${glyph.y})`} data-glyph="rest" data-base={glyph.base}>
          {rest.fill ? <path d={rest.fill} fill="currentColor" /> : null}
          {rest.stroke ? (
            <path
              d={rest.stroke}
              fill="none"
              stroke="currentColor"
              strokeWidth={GLYPH_STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {rest.dots?.map((dot) => (
            <circle key={`${dot.x}-${dot.y}`} cx={dot.x} cy={dot.y} r={dot.r} fill="currentColor" />
          ))}
        </g>
      );
    }
    case 'accidental': {
      const sign = ACCIDENTALS[glyph.sign] ?? ACCIDENTALS[0]!;
      return (
        <g
          transform={`translate(${glyph.x} ${glyph.y})`}
          data-glyph="accidental"
          data-sign={glyph.sign}
        >
          <path
            d={sign.stroke}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            strokeLinecap="round"
          />
          {sign.fill ? <path d={sign.fill} fill="currentColor" /> : null}
        </g>
      );
    }
    case 'tie': {
      const bend = glyph.above ? -6 : 6;
      const mid = (glyph.x1 + glyph.x2) / 2;
      return (
        <path
          d={`M ${glyph.x1} ${glyph.y} Q ${mid} ${glyph.y + bend * 1.6} ${glyph.x2} ${glyph.y} Q ${mid} ${glyph.y + bend * 1.1} ${glyph.x1} ${glyph.y} Z`}
          fill="currentColor"
          data-glyph="tie"
        />
      );
    }
  }
}
