import { layoutPart, parsePart } from '@eventuras/scribo-music-core/score';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { TREBLE_CLEF } from './clef-paths.js';
import { ACCIDENTALS, RESTS } from './glyph-paths.js';
import { NotationLabelsContext } from './labels.js';
import { type NoteMark, ScoreView } from './score-view.js';

// The renderer draws what the layout gives, glyph by glyph; the marks, the lit notes and the current one are the page's.

const count = (html: string, what: RegExp) => html.match(what)?.length ?? 0;

describe('the score drawn', () => {
  it('draws a line of rhythm: one line, the time signature, heads by kind, stems, a beam, rests and bar lines', () => {
    const part = parsePart('q h. | e e re e h | rw');
    const html = renderToStaticMarkup(<ScoreView part={part} view="rhythm" label="En rytme" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="En rytme"');
    expect(html).toContain('data-view="rhythm"');
    expect(html).not.toContain('data-glyph="clef"');
    expect(html).toMatch(/data-glyph="time"[^>]*>.*>4<\/text>.*>4<\/text>/);
    expect(count(html, /data-glyph="head"/g)).toBe(6);
    expect(count(html, /data-shape="half"/g)).toBe(2);
    expect(count(html, /data-glyph="beam"/g)).toBe(1);
    expect(count(html, /data-glyph="rest"/g)).toBe(2);
    expect(html).toContain(RESTS[1]!.fill);
    expect(count(html, /data-glyph="dot"/g)).toBe(1);
    expect(count(html, /data-glyph="barline"/g)).toBe(3);
    expect(html).toContain('data-style="final"');
    // Every event is a group of its own, to mark.
    expect(count(html, /data-event="/g)).toBe(
      layoutPart(part, { view: 'rhythm', width: 640 }).events.length
    );
  });

  it('draws a melody on the staff with the hand-drawn clef and ledger lines', () => {
    const html = renderToStaticMarkup(
      <ScoreView
        part={parsePart('C4:q D4:q E4:h', { clef: 'treble' })}
        view="staff"
        label="En melodi"
      />
    );
    expect(html).toContain('data-clef="treble"');
    expect(html).toContain(TREBLE_CLEF.line);
    expect(count(html, /data-glyph="ledger"/g)).toBe(1);
    expect(count(html, /<line [^>]*y1="[^"]*" y2="[^"]*"/g)).toBeGreaterThan(5);
  });

  it('marks notes with a tone and a sign, lights the ones sounding, and marks the current one', () => {
    const marks = new Map<number, NoteMark>([
      [0, { tone: 'right', sign: '✓', label: 'I takt' }],
      [1, { tone: 'near', sign: '‹', label: 'Litt tidlig' }],
      [2, { tone: 'wrong', sign: '○', label: 'Ikke spilt' }],
    ]);
    const html = renderToStaticMarkup(
      <ScoreView
        part={parsePart('q q h')}
        view="rhythm"
        label="En rytme"
        marks={marks}
        lit={new Set([1])}
        current={2}
      />
    );
    expect(html).toContain('data-mark="right"');
    expect(html).toContain('data-mark="near"');
    expect(html).toContain('data-mark="wrong"');
    // The sign, not the colour alone, with words for a screen reader.
    expect(html).toContain('✓<title>I takt</title>');
    expect(html).toContain('‹<title>Litt tidlig</title>');
    expect(count(html, /data-lit=""/g)).toBe(1);
    expect(count(html, /data-current=""/g)).toBe(1);
    expect(html).toContain('data-current-arrow');
  });

  it('fits a number of bars to a line where they fit at no less than the smallest size, and fills the box as usual where not', () => {
    const tune = parsePart(
      'C4:q C4:q G4:q G4:q | A4:q A4:q G4:h | F4:q F4:q E4:q E4:q | D4:q D4:q C4:h',
      { clef: 'treble' }
    );
    const lines = (html: string) => count(html, /data-glyph="clef"/g);
    // Laid out to a desktop's box before it is measured (640 px at 1.5): three bars and one.
    expect(lines(renderToStaticMarkup(<ScoreView part={tune} view="staff" label="x" />))).toBe(2);
    expect(
      lines(
        renderToStaticMarkup(
          <ScoreView part={tune} view="staff" label="x" fit={{ bars: 4, min: 1.1 }} />
        )
      )
    ).toBe(1);
    expect(
      lines(
        renderToStaticMarkup(
          <ScoreView part={tune} view="staff" label="x" fit={{ bars: 4, min: 1.4 }} />
        )
      )
    ).toBe(2);
  });

  it('sets no colour of its own: classes of the package only, colours from currentColor and the stylesheet', () => {
    const marks = new Map<number, NoteMark>([
      [0, { tone: 'wrong', sign: '○', label: 'Not played' }],
    ]);
    const html = renderToStaticMarkup(
      <ScoreView
        part={parsePart('q q h')}
        view="rhythm"
        label="x"
        marks={marks}
        current={1}
        clock={() => 0}
        className="my-score"
      />
    );
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1]!.split(' '));
    expect(classes).toContain('my-score');
    expect(
      classes.filter((name) => name !== 'my-score' && !name.startsWith('scribo-notation-'))
    ).toEqual([]);
    // Every colour is currentColor: the text's, or a mark's through the stylesheet.
    const colours = [...html.matchAll(/(?:fill|stroke)="([^"]*)"/g)].map((match) => match[1]);
    expect([...new Set(colours)].filter((colour) => colour !== 'none')).toEqual(['currentColor']);
    expect(html).toContain('data-mark="wrong"');
  });

  it('has a playhead only where a clock is given', () => {
    const part = parsePart('q q h');
    expect(renderToStaticMarkup(<ScoreView part={part} view="rhythm" label="x" />)).not.toContain(
      'data-testid="playhead"'
    );
    expect(
      renderToStaticMarkup(<ScoreView part={part} view="rhythm" label="x" clock={() => 0} />)
    ).toContain('data-testid="playhead"');
  });

  it('draws a double sharp and a double flat with signs of their own, not as naturals', () => {
    const html = renderToStaticMarkup(
      <ScoreView part={parsePart('4/4 | C##4:q Ebb4:q C4:h')} view="staff" label="Doubles" />
    );
    expect(html).toContain('data-sign="2"');
    expect(html).toContain('data-sign="-2"');
    for (const sign of [2, -2]) {
      const drawn = ACCIDENTALS[sign];
      expect(drawn, `sign ${sign}`).toBeDefined();
      expect(html).toContain(drawn!.stroke);
      expect(drawn!.stroke).not.toBe(ACCIDENTALS[0]!.stroke);
    }
    // A natural is drawn only where one is written.
    expect(html).not.toContain(ACCIDENTALS[0]!.stroke);
  });

  it('tells a screen reader every mark, with its bar and place, in the picture’s description', () => {
    const marks = new Map<number, NoteMark>([
      [3, { tone: 'wrong', sign: '○', label: 'Not played' }],
      [0, { tone: 'right', sign: '✓', label: 'On the beat' }],
    ]);
    const html = renderToStaticMarkup(
      <ScoreView part={parsePart('q q h | q h q')} view="rhythm" label="Rhythm" marks={marks} />
    );
    const described = html.match(/<svg[^>]* aria-describedby="([^"]+)"/)?.[1];
    expect(described).toBeTruthy();
    // A list outside the picture, which a screen reader reads; the picture's children it does not.
    const list = html.match(
      new RegExp(`<ul id="${described}" class="scribo-notation-marks">(.*?)</ul>`)
    );
    expect(list?.[1]).toBe(
      '<li>Bar 1, note 1: On the beat.</li><li>Bar 2, note 1: Not played.</li>'
    );
    expect(html.indexOf('<ul')).toBeGreaterThan(html.indexOf('</svg>'));
  });

  it('takes the words of a mark from its labels, or from the labels context', () => {
    const marks = new Map<number, NoteMark>([
      [1, { tone: 'near', sign: '‹', label: 'Litt tidlig' }],
    ]);
    const mark = ({ bar, note, label }: { bar: number; note: number; label: string }) =>
      `Takt ${bar}, note ${note}: ${label}.`;
    const own = renderToStaticMarkup(
      <ScoreView
        part={parsePart('q q h')}
        view="rhythm"
        label="Rytme"
        marks={marks}
        labels={{ mark }}
      />
    );
    expect(own).toContain('<li>Takt 1, note 2: Litt tidlig.</li>');
    const context = renderToStaticMarkup(
      <NotationLabelsContext.Provider value={{ mark }}>
        <ScoreView part={parsePart('q q h')} view="rhythm" label="Rytme" marks={marks} />
      </NotationLabelsContext.Provider>
    );
    expect(context).toContain('<li>Takt 1, note 2: Litt tidlig.</li>');
  });

  it('has no description where nothing is marked', () => {
    const html = renderToStaticMarkup(
      <ScoreView part={parsePart('q q h')} view="rhythm" label="Rhythm" marks={new Map()} />
    );
    expect(html).not.toContain('aria-describedby');
    expect(html).not.toContain('scribo-notation-marks');
  });
});
