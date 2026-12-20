// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME } from '../book/create.js';
import type { TextStyle } from '../book/types.js';
import { printer, sampleBook } from '../testing/sample.js';
import { layoutBook, type TextItem } from './layout.js';
import { isMeasured, MEASURED_FAMILIES, MM_PER_POINT, setText } from './set-text.js';

const body = DEFAULT_THEME.text.body as TextStyle;
const title = DEFAULT_THEME.text.title as TextStyle;
const box = { width: 100, height: 60 };

describe('setText', () => {
  it('breaks lines no wider than the box, and stacks them by the line height', () => {
    const text =
      'The boat was pulled up, the house was swept, and the key went back under the third stone by the door.';
    const set = setText(text, box, body, DEFAULT_THEME);
    expect(set.lines.length).toBeGreaterThan(1);
    expect(set.overflow).toBe(false);
    for (const line of set.lines) expect(line.width).toBeLessThanOrEqual(box.width + 1e-6);
    const step = 11 * 1.45 * MM_PER_POINT;
    expect(set.lines[1]?.y).toBeCloseTo(step);
    expect(set.lines.map((line) => line.text).join(' ')).toBe(text);
    expect(set.font).toEqual({
      family: 'Source Sans 3',
      generic: 'sans-serif',
      size: 11,
      weight: 'regular',
      lineHeight: 1.45,
      align: 'start',
    });
  });

  it('puts the baseline where CSS puts it: the letters in the middle of the line', () => {
    const [line] = setText('Sea', box, body, DEFAULT_THEME).lines;
    expect(line?.y).toBe(0);
    expect(line?.baseline).toBeGreaterThan((11 * 1.45 * MM_PER_POINT) / 2);
    expect(line?.baseline).toBeLessThan(11 * 1.45 * MM_PER_POINT);
  });

  it('counts paragraphs, with half a line between them', () => {
    const set = setText('It rained.\n\nWe did not mind.', box, body, DEFAULT_THEME);
    expect(set.lines.map((line) => line.paragraph)).toEqual([0, 1]);
    expect(set.lines[1]?.y).toBeCloseTo(11 * 1.45 * 1.5 * MM_PER_POINT);
  });

  it('sets the words alone: marks are taken out', () => {
    const set = setText('By the **sea**, *again*', box, body, DEFAULT_THEME);
    expect(set.lines.map((line) => line.text)).toEqual(['By the sea, again']);
  });

  it('aligns each line in the box', () => {
    // The theme starts every text at the left, a title too.
    expect(setText('Summer', box, title, DEFAULT_THEME).lines[0]?.x).toBe(0);
    const centred = setText('Summer', box, { ...title, align: 'center' }, DEFAULT_THEME).lines[0];
    expect(centred && centred.x + centred.width / 2).toBeCloseTo(box.width / 2);
    const end = setText('Summer', box, { ...body, align: 'end' }, DEFAULT_THEME).lines[0];
    expect(end && end.x + end.width).toBeCloseTo(box.width);
  });

  it('shrinks a text with a size range until it fits', () => {
    const short = setText('Summer', box, title, DEFAULT_THEME);
    expect(short.font.size).toBe(44);
    const long = setText(
      'A long summer by the sea, and the autumn after it',
      box,
      title,
      DEFAULT_THEME
    );
    expect(long.font.size).toBeLessThan(44);
    expect(long.font.size).toBeGreaterThanOrEqual(20);
    expect(long.overflow).toBe(false);
  });

  it('cuts a text that does not fit at its smallest size, and says so', () => {
    const set = setText('Word after word. '.repeat(200), box, body, DEFAULT_THEME);
    expect(set.overflow).toBe(true);
    expect(set.lines.at(-1)?.text.endsWith('…')).toBe(true);
    const last = set.lines.at(-1);
    expect(last && last.y + 11 * 1.45 * MM_PER_POINT).toBeLessThanOrEqual(box.height + 1e-6);
  });

  it("measures the faces of Ratio UI's themes, and another face with the host's help", () => {
    expect(MEASURED_FAMILIES).toEqual(
      expect.arrayContaining(['Source Sans 3', 'Source Serif 4', 'Fira Sans'])
    );
    expect(isMeasured('Source Serif 4')).toBe(true);
    expect(isMeasured('Playfair Display')).toBe(false);
    const theme = { ...DEFAULT_THEME, fonts: { display: 'Mono', body: 'Mono' } };
    // A face where every character is half an em wide.
    const typefaces = {
      Mono: {
        ascent: 0.8,
        descent: 0.2,
        measure: (text: string, font: { size: number }) => text.length * font.size * 0.5,
        generic: 'serif' as const,
      },
    };
    expect(isMeasured('Mono', typefaces)).toBe(true);
    const set = setText('abcd', box, body, theme, { typefaces });
    expect(set.lines[0]?.width).toBeCloseTo(4 * 11 * 0.5 * MM_PER_POINT);
    expect(set.font.generic).toBe('serif');
  });
});

describe('text in the layout', () => {
  const texts = (items: readonly { kind: string }[]) =>
    items.filter((item): item is TextItem => item.kind === 'text');

  it('gives every text its lines and the font it was set in', () => {
    const layout = layoutBook(sampleBook(), { target: 'screen' });
    const all = [...layout.cover.items, ...layout.pages.flatMap((page) => page.items)];
    for (const item of texts(all)) {
      expect(item.lines.length).toBeGreaterThan(0);
      expect(item.font.size).toBeGreaterThan(0);
      expect(item.overflow).toBeUndefined();
    }
    const body = texts(layout.pages[5]?.items ?? []).find((item) => item.role === 'body');
    expect(body?.lines.map((line) => line.text)).toEqual(['It rained.', 'We did not mind.']);
    expect(body?.markdown).toBe('It rained.\n\nWe did not mind.');
  });

  it('sets the spine along its length, in the middle of its width', () => {
    const layout = layoutBook(sampleBook(), {
      target: 'print',
      printer: { ...printer, spineWidth: () => 12 },
    });
    const spine = texts(layout.cover.items).find((item) => item.turn);
    const line = spine?.lines[0];
    expect(line?.text).toBe('Summer');
    // In the box turned upright: 12 mm tall, as long as the cover is high.
    const tall = (spine?.font.size ?? 0) * (spine?.font.lineHeight ?? 0) * MM_PER_POINT;
    expect(line && line.y + tall / 2).toBeCloseTo(6);
    expect(line && line.x + line.width).toBeLessThanOrEqual(spine?.box.height ?? 0);
  });

  it('shows no text on a guessed spine too thin for it', () => {
    const layout = layoutBook(sampleBook(), { target: 'screen' });
    expect(layout.cover.spineKnown).toBe(false);
    expect(texts(layout.cover.items).some((item) => item.turn)).toBe(false);
  });
});
