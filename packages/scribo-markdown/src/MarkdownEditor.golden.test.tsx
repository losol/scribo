// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { calloutPlugin } from './nodes/callout/index.js';
import { schedulePlugin } from './nodes/schedule/index.js';
import { outline, renderEditor, roundTrip } from './testing/renderEditor.js';
import type { ScriboPlugin } from './types.js';

/**
 * Golden tests for the Markdown round trip: Markdown in through
 * `initialMarkdown`, a mounted `MarkdownEditor`, Markdown out through
 * `onChange`.
 *
 * The expected values are what the editor produced when the tests were
 * written (0.10.7), not what it ideally should produce. They exist to show
 * when a change to the editor alters what consumers get back. Odd or lossy
 * results are kept and explained in a `// current behaviour:` comment; change
 * an expected value only when the change in behaviour is intended.
 */

interface GoldenCase {
  name: string;
  /** The Markdown passed as `initialMarkdown`. */
  markdown: string;
  /** The Markdown the editor reports back. */
  expected: string;
  /** The editor's document after loading, see `outline`. */
  outline: string[];
  /** The result of loading `expected` again, when it differs from `expected`. */
  secondPass?: string;
}

function golden(cases: GoldenCase[], plugins?: ScriboPlugin[]) {
  it.each(cases)('$name', async ({ markdown, expected, outline: expectedOutline, secondPass }) => {
    const rendered = await renderEditor({ initialMarkdown: markdown, plugins });
    expect(outline(rendered.editor)).toEqual(expectedOutline);
    expect(await rendered.exportMarkdown()).toBe(expected);
    rendered.unmount();

    expect(await roundTrip(expected, plugins)).toBe(secondPass ?? expected);
  });
}

afterEach(cleanup);

describe('MarkdownEditor Markdown round trip', () => {
  describe('headings', () => {
    golden([
      {
        name: 'level 1',
        markdown: '# One',
        expected: '# One',
        outline: ['heading tag="h1"', '  text "One"'],
      },
      {
        name: 'level 2',
        markdown: '## Two',
        expected: '## Two',
        outline: ['heading tag="h2"', '  text "Two"'],
      },
      {
        name: 'level 3',
        markdown: '### Three',
        expected: '### Three',
        outline: ['heading tag="h3"', '  text "Three"'],
      },
      {
        name: 'level 4',
        markdown: '#### Four',
        expected: '#### Four',
        outline: ['heading tag="h4"', '  text "Four"'],
      },
      {
        name: 'level 5',
        markdown: '##### Five',
        expected: '##### Five',
        outline: ['heading tag="h5"', '  text "Five"'],
      },
      {
        name: 'level 6',
        markdown: '###### Six',
        expected: '###### Six',
        outline: ['heading tag="h6"', '  text "Six"'],
      },
      {
        name: 'seven hashes',
        markdown: '####### Seven',
        // current behaviour: there is no heading level 7, so the line stays a paragraph.
        expected: '####### Seven',
        outline: ['paragraph', '  text "####### Seven"'],
      },
      {
        name: 'no space after the hash',
        markdown: '#NoSpace',
        // current behaviour: a heading needs a space after the hashes.
        expected: '#NoSpace',
        outline: ['paragraph', '  text "#NoSpace"'],
      },
      {
        name: 'inline formatting in a heading',
        markdown: '## A **bold** heading',
        expected: '## A **bold** heading',
        outline: ['heading tag="h2"', '  text "A "', '  text [bold] "bold"', '  text " heading"'],
      },
      {
        name: 'setext underline',
        markdown: 'Title\n=====',
        // current behaviour: setext headings are not recognised; the underline stays as text.
        expected: 'Title\n=====',
        outline: ['paragraph', '  text "Title"', '  linebreak', '  text "====="'],
      },
      {
        name: 'heading directly followed by text',
        markdown: '# Title\nParagraph',
        // current behaviour: blocks are always separated by a blank line on export.
        expected: '# Title\n\nParagraph',
        outline: ['heading tag="h1"', '  text "Title"', 'paragraph', '  text "Paragraph"'],
      },
    ]);
  });

  describe('paragraphs and line breaks', () => {
    golden([
      {
        name: 'a single paragraph',
        markdown: 'Just a paragraph.',
        expected: 'Just a paragraph.',
        outline: ['paragraph', '  text "Just a paragraph."'],
      },
      {
        name: 'two paragraphs',
        markdown: 'First paragraph.\n\nSecond paragraph.',
        expected: 'First paragraph.\n\nSecond paragraph.',
        outline: [
          'paragraph',
          '  text "First paragraph."',
          'paragraph',
          '  text "Second paragraph."',
        ],
      },
      {
        name: 'a single newline inside a paragraph',
        markdown: 'Line one\nLine two',
        // current behaviour: a single newline is kept as a line break inside the paragraph, not
        // turned into a space as CommonMark would.
        expected: 'Line one\nLine two',
        outline: ['paragraph', '  text "Line one"', '  linebreak', '  text "Line two"'],
      },
      {
        name: 'a hard break with two trailing spaces',
        markdown: 'Line one  \nLine two',
        expected: 'Line one  \nLine two',
        outline: [
          'paragraph',
          '  text "Line one"',
          '  linebreak $={"mdHardLineBreak":"  "}',
          '  text "Line two"',
        ],
      },
      {
        name: 'several blank lines between paragraphs',
        markdown: 'First\n\n\n\nSecond',
        // current behaviour: extra blank lines are dropped.
        expected: 'First\n\nSecond',
        outline: ['paragraph', '  text "First"', 'paragraph', '  text "Second"'],
      },
      {
        name: 'leading and trailing blank lines',
        markdown: '\n\nText\n\n',
        // current behaviour: surrounding blank lines are dropped.
        expected: 'Text',
        outline: ['paragraph', '  text "Text"'],
      },
      {
        name: 'leading spaces',
        markdown: '  indented text',
        // current behaviour: leading spaces are kept as text.
        expected: '  indented text',
        outline: ['paragraph', '  text "  indented text"'],
      },
      {
        name: 'whitespace only',
        markdown: '   ',
        // current behaviour: whitespace-only input becomes an empty document.
        expected: '',
        outline: ['paragraph'],
      },
      {
        name: 'an empty string',
        markdown: '',
        expected: '',
        outline: ['paragraph'],
      },
      {
        name: 'non-ASCII text',
        markdown: 'Blåbærsyltetøy 🎉 «sitat»',
        expected: 'Blåbærsyltetøy 🎉 «sitat»',
        outline: ['paragraph', '  text "Blåbærsyltetøy 🎉 «sitat»"'],
      },
      {
        name: 'a tab character',
        markdown: 'a\tb',
        // current behaviour: the tab becomes its own tab node and is exported unchanged.
        expected: 'a\tb',
        outline: ['paragraph', '  text "a"', '  tab "\\t"', '  text "b"'],
      },
      {
        name: 'Windows line endings',
        markdown: 'one\r\n\r\ntwo',
        // current behaviour: lines are split on "\n" only. The carriage return stays at the end of
        // the text and the output mixes "\r\n" and "\n".
        expected: 'one\r\n\ntwo',
        outline: ['paragraph', '  text "one\\r"', 'paragraph', '  text "two"'],
      },
    ]);
  });

  describe('text formats', () => {
    golden([
      {
        name: 'bold with asterisks',
        markdown: 'Some **bold** text',
        expected: 'Some **bold** text',
        outline: ['paragraph', '  text "Some "', '  text [bold] "bold"', '  text " text"'],
      },
      {
        name: 'bold with underscores',
        markdown: 'Some __bold__ text',
        // current behaviour: bold is always exported with asterisks.
        expected: 'Some **bold** text',
        outline: ['paragraph', '  text "Some "', '  text [bold] "bold"', '  text " text"'],
      },
      {
        name: 'italic with asterisks',
        markdown: 'Some *italic* text',
        expected: 'Some *italic* text',
        outline: ['paragraph', '  text "Some "', '  text [italic] "italic"', '  text " text"'],
      },
      {
        name: 'italic with underscores',
        markdown: 'Some _italic_ text',
        // current behaviour: italic is always exported with asterisks.
        expected: 'Some *italic* text',
        outline: ['paragraph', '  text "Some "', '  text [italic] "italic"', '  text " text"'],
      },
      {
        name: 'bold and italic together',
        markdown: 'Some ***both*** text',
        expected: 'Some ***both*** text',
        outline: ['paragraph', '  text "Some "', '  text [bold,italic] "both"', '  text " text"'],
      },
      {
        name: 'strikethrough',
        markdown: 'Some ~~struck~~ text',
        expected: 'Some ~~struck~~ text',
        outline: [
          'paragraph',
          '  text "Some "',
          '  text [strikethrough] "struck"',
          '  text " text"',
        ],
      },
      {
        name: 'inline code',
        markdown: 'Some `code` text',
        expected: 'Some `code` text',
        outline: ['paragraph', '  text "Some "', '  text [code] "code"', '  text " text"'],
      },
      {
        name: 'Markdown characters inside inline code',
        markdown: 'Use `a * b` and `**c**` here',
        expected: 'Use `a * b` and `**c**` here',
        outline: [
          'paragraph',
          '  text "Use "',
          '  text [code] "a * b"',
          '  text " and "',
          '  text [code] "**c**"',
          '  text " here"',
        ],
      },
      {
        name: 'italic nested in bold',
        markdown: '**bold and *italic* inside**',
        expected: '**bold and *italic* inside**',
        outline: [
          'paragraph',
          '  text [bold] "bold and "',
          '  text [bold,italic] "italic"',
          '  text [bold] " inside"',
        ],
      },
      {
        name: 'bold inline code',
        markdown: '**`x`**',
        expected: '**`x`**',
        outline: ['paragraph', '  text [bold,code] "x"'],
      },
      {
        name: 'highlight',
        markdown: 'A ==highlighted== word',
        // current behaviour: "==" is the stock highlight transformer; it is a text format, not the
        // mark node.
        expected: 'A ==highlighted== word',
        outline: ['paragraph', '  text "A "', '  text [highlight] "highlighted"', '  text " word"'],
      },
      {
        name: 'underscores inside words',
        markdown: 'snake_case_name',
        // current behaviour: not italic, but the underscores come back backslash-escaped.
        expected: 'snake\\_case\\_name',
        outline: ['paragraph', '  text "snake_case_name"'],
      },
      {
        name: 'asterisks inside words',
        markdown: '2*3*4',
        // current behaviour: asterisks inside a word do format, so "3" turns italic.
        expected: '2*3*4',
        outline: ['paragraph', '  text "2"', '  text [italic] "3"', '  text "4"'],
      },
      {
        name: 'spaced asterisks',
        markdown: 'a * b * c',
        // current behaviour: literal asterisks come back backslash-escaped.
        expected: 'a \\* b \\* c',
        outline: ['paragraph', '  text "a * b * c"'],
      },
    ]);
  });

  describe('links', () => {
    golden([
      {
        name: 'an inline link',
        markdown: 'A [link](https://example.com) here',
        expected: 'A [link](https://example.com) here',
        outline: [
          'paragraph',
          '  text "A "',
          '  link url="https://example.com"',
          '    text "link"',
          '  text " here"',
        ],
      },
      {
        name: 'a link with a title',
        markdown: 'A [link](https://example.com "Title") here',
        expected: 'A [link](https://example.com "Title") here',
        outline: [
          'paragraph',
          '  text "A "',
          '  link title="Title" url="https://example.com"',
          '    text "link"',
          '  text " here"',
        ],
      },
      {
        name: 'bold text inside a link',
        markdown: '[**bold link**](https://example.com)',
        expected: '[**bold link**](https://example.com)',
        outline: ['paragraph', '  link url="https://example.com"', '    text [bold] "bold link"'],
      },
      {
        name: 'a link inside bold',
        markdown: '**[bold link](https://example.com)**',
        // current behaviour: the bold markers move inside the link text.
        expected: '[**bold link**](https://example.com)',
        outline: ['paragraph', '  link url="https://example.com"', '    text [bold] "bold link"'],
      },
      {
        name: 'a URL with parentheses',
        markdown: '[wiki](https://en.wikipedia.org/wiki/A_(b))',
        // current behaviour: parentheses in the URL come back backslash-escaped; scribo strips the
        // escapes again on the next load, so the second pass is stable.
        expected: '[wiki](https://en.wikipedia.org/wiki/A_\\(b\\))',
        outline: [
          'paragraph',
          '  link url="https://en.wikipedia.org/wiki/A_(b)"',
          '    text "wiki"',
        ],
      },
      {
        name: 'a relative link',
        markdown: '[page](/events/42)',
        expected: '[page](/events/42)',
        outline: ['paragraph', '  link url="/events/42"', '    text "page"'],
      },
      {
        name: 'a mailto link',
        markdown: '[mail](mailto:me@example.com)',
        expected: '[mail](mailto:me@example.com)',
        outline: ['paragraph', '  link url="mailto:me@example.com"', '    text "mail"'],
      },
      {
        name: 'a bare URL',
        markdown: 'See https://example.com for more',
        // current behaviour: AutoLinkPlugin turns the URL into an autolink node once mounted; it is
        // exported as the bare URL.
        expected: 'See https://example.com for more',
        outline: [
          'paragraph',
          '  text "See "',
          '  autolink isUnlinked=false url="https://example.com"',
          '    text "https://example.com"',
          '  text " for more"',
        ],
      },
      {
        name: 'a bare www address',
        markdown: 'See www.example.com ok',
        // current behaviour: autolinked with "https://" added to the URL, exported as typed.
        expected: 'See www.example.com ok',
        outline: [
          'paragraph',
          '  text "See "',
          '  autolink isUnlinked=false url="https://www.example.com"',
          '    text "www.example.com"',
          '  text " ok"',
        ],
      },
      {
        name: 'a bare e-mail address',
        markdown: 'Mail me@example.com ok',
        // current behaviour: autolinked as "mailto:", exported as typed.
        expected: 'Mail me@example.com ok',
        outline: [
          'paragraph',
          '  text "Mail "',
          '  autolink isUnlinked=false url="mailto:me@example.com"',
          '    text "me@example.com"',
          '  text " ok"',
        ],
      },
      {
        name: 'an angle-bracket autolink',
        markdown: 'See <https://example.com> ok',
        // current behaviour: angle-bracket autolinks are not recognised and stay plain text, and
        // the URL inside is not autolinked either. The `<` is escaped on export, so the text reads
        // back as text.
        expected: 'See &#60;https://example.com> ok',
        outline: ['paragraph', '  text "See <https://example.com> ok"'],
      },
      {
        name: 'a reference-style link',
        markdown: '[ref][1]\n\n[1]: https://example.com',
        // current behaviour: reference links are not resolved; the definition line is text with an
        // autolinked URL, and its `]` is escaped on export, so it does not read back as a
        // definition.
        expected: '[ref][1]\n\n[1&#93;: https://example.com',
        outline: [
          'paragraph',
          '  text "[ref][1]"',
          'paragraph',
          '  text "[1]: "',
          '  autolink isUnlinked=false url="https://example.com"',
          '    text "https://example.com"',
        ],
      },
      {
        name: 'an image',
        markdown: '![alt](https://example.com/a.png)',
        // current behaviour: there is no image node. The "!" stays as text followed by an ordinary
        // link to the image.
        expected: '![alt](https://example.com/a.png)',
        outline: [
          'paragraph',
          '  text "!"',
          '  link url="https://example.com/a.png"',
          '    text "alt"',
        ],
      },
    ]);
  });

  describe('lists', () => {
    golden([
      {
        name: 'an unordered list with dashes',
        markdown: '- one\n- two\n- three',
        expected: '- one\n- two\n- three',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
          '  listitem value=3',
          '    text "three"',
        ],
      },
      {
        name: 'an unordered list with asterisks',
        markdown: '* one\n* two',
        // current behaviour: the list remembers its marker and exports it again.
        expected: '* one\n* two',
        outline: [
          'list $={"mdListMarker":"*"} listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'an unordered list with plus signs',
        markdown: '+ one\n+ two',
        // current behaviour: the list remembers its marker and exports it again.
        expected: '+ one\n+ two',
        outline: [
          'list $={"mdListMarker":"+"} listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'an ordered list',
        markdown: '1. one\n2. two\n3. three',
        expected: '1. one\n2. two\n3. three',
        outline: [
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
          '  listitem value=3',
          '    text "three"',
        ],
      },
      {
        name: 'an ordered list starting at 5',
        markdown: '5. five\n6. six',
        expected: '5. five\n6. six',
        outline: [
          'list listType="number" start=5 tag="ol"',
          '  listitem value=5',
          '    text "five"',
          '  listitem value=6',
          '    text "six"',
        ],
      },
      {
        name: 'an ordered list numbered with ones',
        markdown: '1. one\n1. two',
        // current behaviour: ordered lists are renumbered from their start value.
        expected: '1. one\n2. two',
        outline: [
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'an ordered list with parentheses',
        markdown: '1) one\n2) two',
        // current behaviour: "1)" is not a list marker; the lines stay a paragraph.
        expected: '1) one\n2) two',
        outline: ['paragraph', '  text "1) one"', '  linebreak', '  text "2) two"'],
      },
      {
        name: 'a nested list indented by two spaces',
        markdown: '- one\n  - nested a\n  - nested b\n- two',
        // current behaviour: nesting is always exported with four spaces per level. A nested list
        // sits in a list item of its own, which the outline shows.
        expected: '- one\n    - nested a\n    - nested b\n- two',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    list listType="bullet" start=1 tag="ul"',
          '      listitem value=1',
          '        text "nested a"',
          '      listitem value=2',
          '        text "nested b"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'a nested list indented by four spaces',
        markdown: '- one\n    - nested a\n        - deep\n- two',
        expected: '- one\n    - nested a\n        - deep\n- two',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    list listType="bullet" start=1 tag="ul"',
          '      listitem value=1',
          '        text "nested a"',
          '      listitem value=2',
          '        list listType="bullet" start=1 tag="ul"',
          '          listitem value=1',
          '            text "deep"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'a nested ordered list',
        markdown: '1. one\n   1. inner\n   2. inner two\n2. two',
        // current behaviour: nesting is always exported with four spaces per level.
        expected: '1. one\n    1. inner\n    2. inner two\n2. two',
        outline: [
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    list listType="number" start=1 tag="ol"',
          '      listitem value=1',
          '        text "inner"',
          '      listitem value=2',
          '        text "inner two"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'an ordered list nested in an unordered list',
        markdown: '- one\n    1. inner\n- two',
        expected: '- one\n    1. inner\n- two',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    list listType="number" start=1 tag="ol"',
          '      listitem value=1',
          '        text "inner"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'inline formatting in list items',
        markdown: '- **bold** item\n- [link](https://example.com)\n- `code`',
        expected: '- **bold** item\n- [link](https://example.com)\n- `code`',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text [bold] "bold"',
          '    text " item"',
          '  listitem value=2',
          '    link url="https://example.com"',
          '      text "link"',
          '  listitem value=3',
          '    text [code] "code"',
        ],
      },
      {
        name: 'a loose list',
        markdown: '- one\n\n- two',
        // current behaviour: the blank line between the items is dropped and the list becomes
        // tight.
        expected: '- one\n- two',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
        ],
      },
      {
        name: 'an unordered list followed by an ordered list',
        markdown: '- one\n\n1. two',
        expected: '- one\n\n1. two',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "two"',
        ],
      },
      {
        name: 'a list directly after a paragraph',
        markdown: 'Paragraph\n- a\n- b',
        // current behaviour: blocks are always separated by a blank line on export.
        expected: 'Paragraph\n\n- a\n- b',
        outline: [
          'paragraph',
          '  text "Paragraph"',
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "a"',
          '  listitem value=2',
          '    text "b"',
        ],
      },
      {
        name: 'text directly after a list',
        markdown: '- one\nparagraph',
        // current behaviour: the line becomes part of the last list item, after a line break.
        expected: '- one\nparagraph',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "one"',
          '    linebreak',
          '    text "paragraph"',
        ],
      },
      {
        name: 'task list items',
        markdown: '- [ ] todo\n- [x] done',
        // current behaviour: check lists are not supported. The items are ordinary bullets with the
        // brackets as text, and the `]` of each is escaped on export, so the text does not read
        // back as a task list.
        expected: '- [ &#93; todo\n- [x&#93; done',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "[ ] todo"',
          '  listitem value=2',
          '    text "[x] done"',
        ],
      },
    ]);
  });

  describe('quotes', () => {
    golden([
      {
        name: 'a one-line quote',
        markdown: '> A quote',
        expected: '> A quote',
        outline: ['quote', '  text "A quote"'],
      },
      {
        name: 'a two-line quote',
        markdown: '> Line one\n> Line two',
        expected: '> Line one\n> Line two',
        outline: ['quote', '  text "Line one"', '  linebreak', '  text "Line two"'],
      },
      {
        name: 'a quote with two paragraphs',
        markdown: '> Para one\n>\n> Para two',
        // current behaviour: a quote holds lines, not paragraphs. The empty ">" line becomes the
        // text ">" and is exported as "> >".
        expected: '> Para one\n> >\n> Para two',
        outline: [
          'quote',
          '  text "Para one"',
          '  linebreak',
          '  text ">"',
          '  linebreak',
          '  text "Para two"',
        ],
      },
      {
        name: 'inline formatting in a quote',
        markdown: '> A **bold** quote',
        expected: '> A **bold** quote',
        outline: ['quote', '  text "A "', '  text [bold] "bold"', '  text " quote"'],
      },
      {
        name: 'a nested quote',
        markdown: '> > nested',
        // current behaviour: quotes do not nest; the inner ">" is text.
        expected: '> > nested',
        outline: ['quote', '  text "> nested"'],
      },
      {
        name: 'a lazy continuation line',
        markdown: '> one\ntwo',
        // current behaviour: the line joins the quote and gets its own ">" on export.
        expected: '> one\n> two',
        outline: ['quote', '  text "one"', '  linebreak', '  text "two"'],
      },
      {
        name: 'two quotes',
        markdown: '> one\n\n> two',
        expected: '> one\n\n> two',
        outline: ['quote', '  text "one"', 'quote', '  text "two"'],
      },
    ]);
  });

  describe('code blocks', () => {
    golden([
      {
        name: 'a fenced block',
        markdown: '```\nconst a = 1;\n```',
        expected: '```\nconst a = 1;\n```',
        outline: ['code', '  text "const a = 1;"'],
      },
      {
        name: 'a fenced block with a language',
        markdown: '```js\nconst a = 1;\nconst b = 2;\n```',
        expected: '```js\nconst a = 1;\nconst b = 2;\n```',
        // Each line of a block is a text node of its own, with a line break between.
        outline: [
          'code language="js"',
          '  text "const a = 1;"',
          '  linebreak',
          '  text "const b = 2;"',
        ],
      },
      {
        name: 'a blank line inside a block',
        markdown: '```ts\nline 1\n\nline 3\n```',
        expected: '```ts\nline 1\n\nline 3\n```',
        outline: [
          'code language="ts"',
          '  text "line 1"',
          '  linebreak',
          '  linebreak',
          '  text "line 3"',
        ],
      },
      {
        name: 'Markdown inside a block',
        markdown: '```\n# not a heading\n**not bold**\n\\*kept\\*\n```',
        // current behaviour: Markdown inside the block is left alone, but scribo strips backslash
        // escapes from the whole document before parsing, code blocks included.
        expected: '```\n# not a heading\n**not bold**\n*kept*\n```',
        outline: [
          'code',
          '  text "# not a heading"',
          '  linebreak',
          '  text "**not bold**"',
          '  linebreak',
          '  text "*kept*"',
        ],
      },
      {
        name: 'indentation inside a block',
        markdown: '```py\ndef f():\n    return 1\n```',
        expected: '```py\ndef f():\n    return 1\n```',
        outline: [
          'code language="py"',
          '  text "def f():"',
          '  linebreak',
          '  text "    return 1"',
        ],
      },
      {
        name: 'an unclosed fence',
        markdown: '```js\nconst a = 1;',
        // current behaviour: the fence is closed on export.
        expected: '```js\nconst a = 1;\n```',
        outline: ['code language="js"', '  text "const a = 1;"'],
      },
      {
        name: 'a one-line fence',
        markdown: '```js const a = 1;```',
        // current behaviour: the language is lost: everything between the fences becomes the code.
        expected: '```\njs const a = 1;\n```',
        outline: ['code', '  text "js const a = 1;"'],
      },
      {
        name: 'a tilde fence',
        markdown: '~~~\ncode\n~~~',
        // current behaviour: tilde fences are not recognised; the tildes come back escaped.
        expected: '\\~\\~\\~\ncode\n\\~\\~\\~',
        outline: [
          'paragraph',
          '  text "~~~"',
          '  linebreak',
          '  text "code"',
          '  linebreak',
          '  text "~~~"',
        ],
      },
      {
        name: 'an indented code block',
        markdown: '    indented code',
        // current behaviour: indented code blocks are not recognised; the indentation stays as
        // text.
        expected: '    indented code',
        outline: ['paragraph', '  text "    indented code"'],
      },
      {
        name: 'a block between paragraphs',
        markdown: 'Before\n\n```\ncode\n```\n\nAfter',
        expected: 'Before\n\n```\ncode\n```\n\nAfter',
        outline: [
          'paragraph',
          '  text "Before"',
          'code',
          '  text "code"',
          'paragraph',
          '  text "After"',
        ],
      },
    ]);
  });

  describe('horizontal rules', () => {
    golden([
      {
        name: 'three dashes',
        markdown: '---',
        // current behaviour: the editor registers a horizontal rule node, but no Markdown
        // transformer maps to it. "---" stays a paragraph with the text "---".
        expected: '---',
        outline: ['paragraph', '  text "---"'],
      },
      {
        name: 'three dashes between paragraphs',
        markdown: 'Above\n\n---\n\nBelow',
        // current behaviour: three paragraphs, the middle one with the text "---".
        expected: 'Above\n\n---\n\nBelow',
        outline: [
          'paragraph',
          '  text "Above"',
          'paragraph',
          '  text "---"',
          'paragraph',
          '  text "Below"',
        ],
      },
      {
        name: 'three dashes without blank lines',
        markdown: 'Above\n---\nBelow',
        // current behaviour: one paragraph with line breaks; not a setext heading either.
        expected: 'Above\n---\nBelow',
        outline: [
          'paragraph',
          '  text "Above"',
          '  linebreak',
          '  text "---"',
          '  linebreak',
          '  text "Below"',
        ],
      },
      {
        name: 'three asterisks',
        markdown: '***',
        // current behaviour: a paragraph with the text "***", exported escaped.
        expected: '\\*\\*\\*',
        outline: ['paragraph', '  text "***"'],
      },
      {
        name: 'three underscores',
        markdown: '___',
        // current behaviour: a paragraph with the text "___", exported escaped.
        expected: '\\_\\_\\_',
        outline: ['paragraph', '  text "___"'],
      },
    ]);
  });

  describe('backslash escapes', () => {
    golden([
      {
        name: 'escaped asterisks',
        markdown: 'Literal \\*stars\\* here',
        // current behaviour: the escapes are stripped before parsing, so the text turns italic.
        expected: 'Literal *stars* here',
        outline: ['paragraph', '  text "Literal "', '  text [italic] "stars"', '  text " here"'],
      },
      {
        name: 'an escaped underscore',
        markdown: 'snake\\_case',
        // current behaviour: stripped on load and escaped again on export, so this one survives.
        expected: 'snake\\_case',
        outline: ['paragraph', '  text "snake_case"'],
      },
      {
        name: 'escaped underscores around a word',
        markdown: '\\_not italic\\_',
        // current behaviour: the escapes are stripped before parsing, so the text turns italic.
        expected: '*not italic*',
        outline: ['paragraph', '  text [italic] "not italic"'],
      },
      {
        name: 'an escaped hash',
        markdown: '\\# Not a heading',
        // current behaviour: the escape is stripped before parsing, so the line turns into a
        // heading.
        expected: '# Not a heading',
        outline: ['heading tag="h1"', '  text "Not a heading"'],
      },
      {
        name: 'escaped brackets',
        markdown: '\\[not a link\\](https://example.com)',
        // current behaviour: the escapes are stripped before parsing, so this turns into a link.
        expected: '[not a link](https://example.com)',
        outline: ['paragraph', '  link url="https://example.com"', '    text "not a link"'],
      },
      {
        name: 'an escaped dash',
        markdown: '\\- not a list',
        // current behaviour: the escape is stripped before parsing, so the line turns into a list.
        expected: '- not a list',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "not a list"',
        ],
      },
      {
        name: 'an escaped plus',
        markdown: '1 \\+ 1',
        // current behaviour: the escape is dropped; a plus inside a line needs none.
        expected: '1 + 1',
        outline: ['paragraph', '  text "1 + 1"'],
      },
      {
        name: 'escaped backticks',
        markdown: '\\`not code\\`',
        // current behaviour: the escapes are stripped before parsing, so the text turns into code.
        expected: '`not code`',
        outline: ['paragraph', '  text [code] "not code"'],
      },
      {
        name: 'escaped parentheses',
        markdown: 'f\\(x\\)',
        // current behaviour: the escapes are dropped.
        expected: 'f(x)',
        outline: ['paragraph', '  text "f(x)"'],
      },
      {
        name: 'an escaped backslash',
        markdown: 'a \\\\ b',
        // current behaviour: the backslash is not in the stripped set; it is parsed as an escaped
        // backslash and exported the same way.
        expected: 'a \\\\ b',
        outline: ['paragraph', '  text "a \\\\ b"'],
      },
      {
        name: 'an escaped backslash before an asterisk',
        markdown: 'a \\\\*b\\\\* c',
        // current behaviour: the stripping regex matches the second backslash together with the
        // asterisk, leaving "\*". That survives one pass as a literal asterisk, and loading the
        // output again strips it too, so the text turns italic.
        expected: 'a \\*b\\* c',
        secondPass: 'a *b* c',
        outline: ['paragraph', '  text "a *b* c"'],
      },
      {
        name: 'escapes scribo does not strip',
        markdown: 'a \\> b \\! c \\. d \\~ e \\| f',
        // current behaviour: only * _ ` [ ] ( ) # + - are stripped by scribo. The rest are
        // unescaped by the Markdown import, and only "~" is escaped again on export.
        expected: 'a > b ! c . d \\~ e | f',
        outline: ['paragraph', '  text "a > b ! c . d ~ e | f"'],
      },
      {
        name: 'an escaped ordered list marker',
        markdown: '1\\. not a list',
        // current behaviour: the escape is honoured on this pass and the line stays a paragraph,
        // but it is exported without the escape, so loading the output again gives an ordered list.
        expected: '1. not a list',
        outline: ['paragraph', '  text "1. not a list"'],
      },
      {
        name: 'escapes inside inline code',
        markdown: 'Use `a \\* b` here',
        // current behaviour: escapes are stripped inside inline code too.
        expected: 'Use `a * b` here',
        outline: ['paragraph', '  text "Use "', '  text [code] "a * b"', '  text " here"'],
      },
      {
        name: 'a lone backslash',
        markdown: 'C:\\temp\\file',
        // current behaviour: literal backslashes come back doubled.
        expected: 'C:\\\\temp\\\\file',
        outline: ['paragraph', '  text "C:\\\\temp\\\\file"'],
      },
    ]);
  });

  describe('syntax the editor does not know', () => {
    golden([
      {
        name: 'a table',
        markdown: '| a | b |\n| - | - |\n| 1 | 2 |',
        // current behaviour: tables are not parsed. The rows stay text in one paragraph.
        expected: '| a | b |\n| - | - |\n| 1 | 2 |',
        outline: [
          'paragraph',
          '  text "| a | b |"',
          '  linebreak',
          '  text "| - | - |"',
          '  linebreak',
          '  text "| 1 | 2 |"',
        ],
      },
      {
        name: 'a hashtag',
        markdown: 'A #hashtag here',
        // current behaviour: plain text.
        expected: 'A #hashtag here',
        outline: ['paragraph', '  text "A #hashtag here"'],
      },
      {
        name: 'inline HTML',
        markdown: 'A <b>tag</b> and <br> here',
        // current behaviour: HTML is shown as literal text, and exported with each `<` that would
        // start a tag escaped, so it reads back, and renders, as text.
        expected: 'A &#60;b>tag&#60;/b> and &#60;br> here',
        outline: ['paragraph', '  text "A <b>tag</b> and <br> here"'],
      },
      {
        name: 'an HTML block',
        markdown: '<div class="x">\nhtml\n</div>',
        // current behaviour: HTML is shown as literal text, and exported with each `<` that would
        // start a tag escaped, so it reads back, and renders, as text.
        expected: '&#60;div class="x">\nhtml\n&#60;/div>',
        outline: [
          'paragraph',
          '  text "<div class=\\"x\\">"',
          '  linebreak',
          '  text "html"',
          '  linebreak',
          '  text "</div>"',
        ],
      },
      {
        name: 'HTML entities',
        markdown: 'A &amp; B &lt; C',
        // current behaviour: entities are not decoded.
        expected: 'A &amp; B &lt; C',
        outline: ['paragraph', '  text "A &amp; B &lt; C"'],
      },
      {
        name: 'subscript tildes',
        markdown: 'H~2~O',
        // current behaviour: the tildes come back backslash-escaped.
        expected: 'H\\~2\\~O',
        outline: ['paragraph', '  text "H~2~O"'],
      },
      {
        name: 'a footnote',
        markdown: 'Text[^1]\n\n[^1]: Note',
        // current behaviour: footnotes stay text. The `]` of the definition is escaped on export,
        // so it does not read back as a link reference definition.
        expected: 'Text[^1]\n\n[^1&#93;: Note',
        outline: ['paragraph', '  text "Text[^1]"', 'paragraph', '  text "[^1]: Note"'],
      },
      {
        name: 'comparison signs',
        markdown: '1 < 2 > 0',
        expected: '1 < 2 > 0',
        outline: ['paragraph', '  text "1 < 2 > 0"'],
      },
    ]);
  });

  describe('whole documents', () => {
    golden([
      {
        name: 'every block type with blank lines',
        markdown:
          '# Title\n\nIntro with **bold**, *italic*, ~~struck~~, `code` and a [link](https://example.com).\n\n## Section\n\n- a\n- b\n    - c\n\n1. one\n2. two\n\n> quote\n\n```js\ncode\n```\n\nEnd.',
        expected:
          '# Title\n\nIntro with **bold**, *italic*, ~~struck~~, `code` and a [link](https://example.com).\n\n## Section\n\n- a\n- b\n    - c\n\n1. one\n2. two\n\n> quote\n\n```js\ncode\n```\n\nEnd.',
        outline: [
          'heading tag="h1"',
          '  text "Title"',
          'paragraph',
          '  text "Intro with "',
          '  text [bold] "bold"',
          '  text ", "',
          '  text [italic] "italic"',
          '  text ", "',
          '  text [strikethrough] "struck"',
          '  text ", "',
          '  text [code] "code"',
          '  text " and a "',
          '  link url="https://example.com"',
          '    text "link"',
          '  text "."',
          'heading tag="h2"',
          '  text "Section"',
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "a"',
          '  listitem value=2',
          '    text "b"',
          '  listitem value=3',
          '    list listType="bullet" start=1 tag="ul"',
          '      listitem value=1',
          '        text "c"',
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "one"',
          '  listitem value=2',
          '    text "two"',
          'quote',
          '  text "quote"',
          'code language="js"',
          '  text "code"',
          'paragraph',
          '  text "End."',
        ],
      },
      {
        name: 'blocks without blank lines',
        markdown: '# Title\n## Sub\ntext\n> q\n- l\n1. n',
        // current behaviour: blocks are always separated by a blank line on export.
        expected: '# Title\n\n## Sub\n\ntext\n\n> q\n\n- l\n\n1. n',
        outline: [
          'heading tag="h1"',
          '  text "Title"',
          'heading tag="h2"',
          '  text "Sub"',
          'paragraph',
          '  text "text"',
          'quote',
          '  text "q"',
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text "l"',
          'list listType="number" start=1 tag="ol"',
          '  listitem value=1',
          '    text "n"',
        ],
      },
    ]);
  });
});

// The plugin order must not matter: eventuras may pass them either way.
describe.each([
  ['schedule, then callout', [schedulePlugin, calloutPlugin]],
  ['callout, then schedule', [calloutPlugin, schedulePlugin]],
])('MarkdownEditor Markdown round trip with plugins (%s)', (_order, plugins) => {
  describe('callout', () => {
    golden(
      [
        {
          name: 'a note',
          markdown: '> [!NOTE]\n> A note',
          expected: '> [!NOTE]\n> A note',
          outline: ['callout calloutType="NOTE"', '  paragraph', '    text "A note"'],
        },
        {
          name: 'a tip',
          markdown: '> [!TIP]\n> A tip',
          expected: '> [!TIP]\n> A tip',
          outline: ['callout calloutType="TIP"', '  paragraph', '    text "A tip"'],
        },
        {
          name: 'an important callout',
          markdown: '> [!IMPORTANT]\n> Important',
          expected: '> [!IMPORTANT]\n> Important',
          outline: ['callout calloutType="IMPORTANT"', '  paragraph', '    text "Important"'],
        },
        {
          name: 'a warning',
          markdown: '> [!WARNING]\n> A warning',
          expected: '> [!WARNING]\n> A warning',
          outline: ['callout calloutType="WARNING"', '  paragraph', '    text "A warning"'],
        },
        {
          name: 'a caution',
          markdown: '> [!CAUTION]\n> Careful',
          expected: '> [!CAUTION]\n> Careful',
          outline: ['callout calloutType="CAUTION"', '  paragraph', '    text "Careful"'],
        },
        {
          name: 'two lines',
          markdown: '> [!WARNING]\n> Line **one**\n> Line two',
          // current behaviour: lines of one paragraph keep their line break.
          expected: '> [!WARNING]\n> Line **one**\n> Line two',
          outline: [
            'callout calloutType="WARNING"',
            '  paragraph',
            '    text "Line "',
            '    text [bold] "one"',
            '    linebreak',
            '    text "Line two"',
          ],
        },
        {
          name: 'inline formatting',
          markdown: '> [!NOTE]\n> See [link](https://example.com), *italic* and `code`',
          expected: '> [!NOTE]\n> See [link](https://example.com), *italic* and `code`',
          outline: [
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "See "',
            '    link url="https://example.com"',
            '      text "link"',
            '    text ", "',
            '    text [italic] "italic"',
            '    text " and "',
            '    text [code] "code"',
          ],
        },
        {
          name: 'two paragraphs',
          markdown: '> [!NOTE]\n> Para one\n>\n> Para two',
          // current behaviour: LOSSY. The callout holds two paragraphs, but the export joins the
          // children with nothing between them, so the paragraph break is lost.
          expected: '> [!NOTE]\n> Para onePara two',
          outline: [
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "Para one"',
            '  paragraph',
            '    text "Para two"',
          ],
        },
        {
          name: 'a list inside',
          markdown: '> [!TIP]\n> - a\n> - b',
          // current behaviour: LOSSY. The list is parsed inside the callout, but the export writes
          // only the text of the items, run together.
          expected: '> [!TIP]\n> ab',
          outline: [
            'callout calloutType="TIP"',
            '  list listType="bullet" start=1 tag="ul"',
            '    listitem value=1',
            '      text "a"',
            '    listitem value=2',
            '      text "b"',
          ],
        },
        {
          name: 'a heading inside',
          markdown: '> [!NOTE]\n> ## Heading\n> text',
          // current behaviour: LOSSY. The heading is parsed inside the callout, but the export
          // writes its text only, run together with the next paragraph.
          expected: '> [!NOTE]\n> Headingtext',
          outline: [
            'callout calloutType="NOTE"',
            '  heading tag="h2"',
            '    text "Heading"',
            '  paragraph',
            '    text "text"',
          ],
        },
        {
          name: 'a schedule line inside',
          markdown: '> [!NOTE]\n> - **09:00** Talk',
          // current behaviour: the callout content is parsed with the stock transformers only, so a
          // schedule line is an ordinary list item, and the list marker is lost on export.
          expected: '> [!NOTE]\n> **09:00** Talk',
          outline: [
            'callout calloutType="NOTE"',
            '  list listType="bullet" start=1 tag="ul"',
            '    listitem value=1',
            '      text [bold] "09:00"',
            '      text " Talk"',
          ],
        },
        {
          name: 'no content',
          markdown: '> [!NOTE]',
          // current behaviour: an empty callout gets an empty paragraph and exports an empty quoted
          // line with a trailing space.
          expected: '> [!NOTE]\n> ',
          outline: ['callout calloutType="NOTE"', '  paragraph'],
        },
        {
          name: 'a lowercase type',
          markdown: '> [!note]\n> lower',
          // current behaviour: the type is case-sensitive; this is an ordinary quote.
          expected: '> [!note]\n> lower',
          outline: ['quote', '  text "[!note]"', '  linebreak', '  text "lower"'],
        },
        {
          name: 'an unknown type',
          markdown: '> [!FOO]\n> x',
          // current behaviour: an unknown type is an ordinary quote.
          expected: '> [!FOO]\n> x',
          outline: ['quote', '  text "[!FOO]"', '  linebreak', '  text "x"'],
        },
        {
          name: 'no space after the quote marker',
          markdown: '>[!NOTE]\n>tight',
          // current behaviour: accepted, and exported with the spaces added.
          expected: '> [!NOTE]\n> tight',
          outline: ['callout calloutType="NOTE"', '  paragraph', '    text "tight"'],
        },
        {
          name: 'between paragraphs',
          markdown: 'Before\n\n> [!NOTE]\n> A note\n\nAfter',
          expected: 'Before\n\n> [!NOTE]\n> A note\n\nAfter',
          outline: [
            'paragraph',
            '  text "Before"',
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "A note"',
            'paragraph',
            '  text "After"',
          ],
        },
        {
          name: 'text directly before and after',
          markdown: 'Before\n> [!NOTE]\n> A note\nAfter',
          // current behaviour: LOSSY. The callout ends at the first line not starting with ">", and
          // that line ("After") is dropped from the document.
          expected: 'Before\n\n> [!NOTE]\n> A note',
          outline: [
            'paragraph',
            '  text "Before"',
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "A note"',
          ],
        },
        {
          name: 'two callouts',
          markdown: '> [!NOTE]\n> one\n\n> [!TIP]\n> two',
          expected: '> [!NOTE]\n> one\n\n> [!TIP]\n> two',
          outline: [
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "one"',
            'callout calloutType="TIP"',
            '  paragraph',
            '    text "two"',
          ],
        },
        {
          name: 'a callout as the last block after text',
          markdown: 'Before\n\n> [!NOTE]\n> A note',
          expected: 'Before\n\n> [!NOTE]\n> A note',
          outline: [
            'paragraph',
            '  text "Before"',
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "A note"',
          ],
        },
        {
          name: 'a plain quote next to a callout',
          markdown: '> plain quote\n\n> [!NOTE]\n> note',
          expected: '> plain quote\n\n> [!NOTE]\n> note',
          outline: [
            'quote',
            '  text "plain quote"',
            'callout calloutType="NOTE"',
            '  paragraph',
            '    text "note"',
          ],
        },
      ],
      plugins
    );
  });

  describe('schedule', () => {
    golden(
      [
        {
          name: 'time, title, speaker and description',
          markdown: '- **09:00-10:00** Title | Speaker | Description',
          expected: '- **09:00-10:00** Title | Speaker | Description',
          outline: [
            'schedule-item data={"time":"09:00-10:00","title":"Title","speaker":"Speaker","description":"Description"}',
          ],
        },
        {
          name: 'an en dash in the time range',
          markdown: '- **09:00–10:00** Title | Speaker',
          expected: '- **09:00–10:00** Title | Speaker',
          outline: [
            'schedule-item data={"time":"09:00–10:00","title":"Title","speaker":"Speaker"}',
          ],
        },
        {
          name: 'a start time only',
          markdown: '- **9:00** Title only',
          expected: '- **9:00** Title only',
          outline: ['schedule-item data={"time":"9:00","title":"Title only"}'],
        },
        {
          name: 'dots in the time',
          markdown: '- **09.00-10.30** Title',
          // current behaviour: dots in the time are replaced by colons.
          expected: '- **09:00-10:30** Title',
          outline: ['schedule-item data={"time":"09:00-10:30","title":"Title"}'],
        },
        {
          name: 'a space before the closing bold marker',
          markdown: '- **17:30-18:15 ** A really cool lecture | Leo Losen',
          // current behaviour: the time is trimmed.
          expected: '- **17:30-18:15** A really cool lecture | Leo Losen',
          outline: [
            'schedule-item data={"time":"17:30-18:15","title":"A really cool lecture","speaker":"Leo Losen"}',
          ],
        },
        {
          name: 'spaces around the dash',
          markdown: '- **09:00 - 10:00** Title',
          // current behaviour: spaces around the dash are kept.
          expected: '- **09:00 - 10:00** Title',
          outline: ['schedule-item data={"time":"09:00 - 10:00","title":"Title"}'],
        },
        {
          name: 'consecutive items',
          markdown: '- **09:00** One\n- **10:00** Two | Sp\n- **11:00** Three | Sp | Desc',
          // current behaviour: every schedule item is a block of its own, so the export puts a
          // blank line between consecutive items.
          expected: '- **09:00** One\n\n- **10:00** Two | Sp\n\n- **11:00** Three | Sp | Desc',
          outline: [
            'schedule-item data={"time":"09:00","title":"One"}',
            'schedule-item data={"time":"10:00","title":"Two","speaker":"Sp"}',
            'schedule-item data={"time":"11:00","title":"Three","speaker":"Sp","description":"Desc"}',
          ],
        },
        {
          name: 'items mixed with ordinary list items',
          markdown: '- **09:00** One\n- plain item\n- **10:00** Two',
          // current behaviour: the list is split up around the schedule items, with blank lines.
          expected: '- **09:00** One\n\n- plain item\n\n- **10:00** Two',
          outline: [
            'schedule-item data={"time":"09:00","title":"One"}',
            'list listType="bullet" start=1 tag="ul"',
            '  listitem value=1',
            '    text "plain item"',
            'schedule-item data={"time":"10:00","title":"Two"}',
          ],
        },
        {
          name: 'an empty speaker',
          markdown: '- **09:00** Title | | Desc',
          // current behaviour: LOSSY. The empty speaker is dropped, so the description moves into
          // the speaker position.
          expected: '- **09:00** Title | Desc',
          outline: ['schedule-item data={"time":"09:00","title":"Title","description":"Desc"}'],
        },
        {
          name: 'Markdown in the fields',
          markdown: '- **09:00** A **bold** title | [x](https://example.com)',
          // current behaviour: the fields are plain strings; Markdown in them is kept verbatim and
          // not rendered in the editor.
          expected: '- **09:00** A **bold** title | [x](https://example.com)',
          outline: [
            'schedule-item data={"time":"09:00","title":"A **bold** title","speaker":"[x](https://example.com)"}',
          ],
        },
        {
          name: 'more than three fields',
          markdown: '- **09:00** a | b | c | d',
          // current behaviour: LOSSY. Fields after the third are dropped.
          expected: '- **09:00** a | b | c',
          outline: [
            'schedule-item data={"time":"09:00","title":"a","speaker":"b","description":"c"}',
          ],
        },
        {
          name: 'an asterisk list marker',
          markdown: '* **09:00** Title',
          // current behaviour: only "-" starts a schedule item; this is an ordinary list.
          expected: '* **09:00** Title',
          outline: [
            'list $={"mdListMarker":"*"} listType="bullet" start=1 tag="ul"',
            '  listitem value=1',
            '    text [bold] "09:00"',
            '    text " Title"',
          ],
        },
        {
          name: 'a time without a title',
          markdown: '- **09:00**',
          // current behaviour: a time with nothing after it is an ordinary list item.
          expected: '- **09:00**',
          outline: [
            'list listType="bullet" start=1 tag="ul"',
            '  listitem value=1',
            '    text [bold] "09:00"',
          ],
        },
        {
          name: 'bold text that is not a time',
          markdown: '- **Lunch** in the canteen',
          // current behaviour: an ordinary list item.
          expected: '- **Lunch** in the canteen',
          outline: [
            'list listType="bullet" start=1 tag="ul"',
            '  listitem value=1',
            '    text [bold] "Lunch"',
            '    text " in the canteen"',
          ],
        },
        {
          name: 'a programme inside a document',
          markdown: '## Program\n\n- **09:00** One\n- **10:00** Two\n\nText',
          // current behaviour: the export puts a blank line between consecutive items.
          expected: '## Program\n\n- **09:00** One\n\n- **10:00** Two\n\nText',
          outline: [
            'heading tag="h2"',
            '  text "Program"',
            'schedule-item data={"time":"09:00","title":"One"}',
            'schedule-item data={"time":"10:00","title":"Two"}',
            'paragraph',
            '  text "Text"',
          ],
        },
        {
          name: 'an ordinary list',
          markdown: '- one\n- two',
          expected: '- one\n- two',
          outline: [
            'list listType="bullet" start=1 tag="ul"',
            '  listitem value=1',
            '    text "one"',
            '  listitem value=2',
            '    text "two"',
          ],
        },
      ],
      plugins
    );
  });
});

describe('MarkdownEditor Markdown round trip, plain', () => {
  describe('without the plugins', () => {
    golden([
      {
        name: 'callout syntax',
        markdown: '> [!NOTE]\n> A note',
        // current behaviour: an ordinary quote with "[!NOTE]" as its first line.
        expected: '> [!NOTE]\n> A note',
        outline: ['quote', '  text "[!NOTE]"', '  linebreak', '  text "A note"'],
      },
      {
        name: 'schedule syntax',
        markdown: '- **09:00-10:00** Title | Speaker | Description',
        // current behaviour: an ordinary list item starting with bold text.
        expected: '- **09:00-10:00** Title | Speaker | Description',
        outline: [
          'list listType="bullet" start=1 tag="ul"',
          '  listitem value=1',
          '    text [bold] "09:00-10:00"',
          '    text " Title | Speaker | Description"',
        ],
      },
    ]);
  });
});
