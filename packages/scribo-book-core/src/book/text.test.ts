import { describe, expect, it } from 'vitest';
import { plainText, readText, type TextParagraph } from './text.js';

const words = (paragraphs: TextParagraph[]) =>
  paragraphs
    .map(({ runs }) => runs.map((run) => ('text' in run ? run.text : '\n')).join(''))
    .join('\n\n');

describe('readText', () => {
  it('parts paragraphs at blank lines and keeps line breaks', () => {
    expect(readText('It rained.\n\nWe did not mind.\nMuch.')).toEqual([
      { runs: [{ text: 'It rained.' }] },
      { runs: [{ text: 'We did not mind.' }, { break: true }, { text: 'Much.' }] },
    ]);
    expect(readText('  \n\n')).toEqual([]);
    expect(readText('one  \ntwo\\\nthree')).toEqual([
      {
        runs: [
          { text: 'one' },
          { break: true },
          { text: 'two' },
          { break: true },
          { text: 'three' },
        ],
      },
    ]);
  });

  it('reads bold, italic, code and links, nested too', () => {
    expect(readText('By the **sea**')).toEqual([
      { runs: [{ text: 'By the ' }, { text: 'sea', bold: true }] },
    ]);
    expect(readText('*one* _two_ `three`')[0]?.runs).toEqual([
      { text: 'one', italic: true },
      { text: ' ' },
      { text: 'two', italic: true },
      { text: ' ' },
      { text: 'three', code: true },
    ]);
    expect(readText('**a *b* c**')[0]?.runs).toEqual([
      { text: 'a ', bold: true },
      { text: 'b', bold: true, italic: true },
      { text: ' c', bold: true },
    ]);
    expect(readText('See [the **quay**](https://example.org/q "Quay").')[0]?.runs).toEqual([
      { text: 'See ' },
      { text: 'the ', href: 'https://example.org/q' },
      { text: 'quay', href: 'https://example.org/q', bold: true },
      { text: '.' },
    ]);
  });

  it('leaves alone what is not a mark', () => {
    expect(readText('2 * 3 * 4')[0]?.runs).toEqual([{ text: '2 * 3 * 4' }]);
    expect(readText('snake_case_name')[0]?.runs).toEqual([{ text: 'snake_case_name' }]);
    expect(readText('\\*not italic\\*')[0]?.runs).toEqual([{ text: '*not italic*' }]);
    expect(readText('![A boat](boat.jpg) at the quay')[0]?.runs).toEqual([
      { text: 'A boat at the quay' },
    ]);
    expect(readText('# Not a heading')[0]?.runs).toEqual([{ text: '# Not a heading' }]);
  });

  it('has the words plainText has', () => {
    for (const text of [
      'By the **sea**',
      'It rained.\n\nWe did not mind.',
      '*one* _two_ `three` and [four](https://example.org)',
      '**a *b* c** \\*d\\* snake_case 2 * 3',
      'A line\nand another  \nand a third',
      '![A boat](boat.jpg) __bold__ too',
    ]) {
      expect(words(readText(text)), text).toBe(plainText(text));
    }
  });
});
