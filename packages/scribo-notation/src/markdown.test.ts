// @vitest-environment node
import { BaseExtension } from '@eventuras/scribo-core';
import { CodeBlocksExtension } from '@eventuras/scribo-core/extensions/code';
import { HeadingExtension } from '@eventuras/scribo-core/extensions/heading';
import {
  exportMarkdown,
  getMarkdownTransformers,
  importMarkdown,
  MarkdownExtension,
} from '@eventuras/scribo-core/markdown';
import { $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import {
  $isNotationNode,
  formatNotationMarkdown,
  NotationExtension,
  readNotation,
} from './index.js';
import { NOTATION_TRANSFORMER } from './markdown.js';
import { blocks, buildEditor, read } from './testing/editor.js';

// The music in these tests is made up for them.
const MELODY = '3/4 K:1 | G4:q B4:q D5:q | C5:h B4:q | A4:q. G4:e F#4:q | G4:h.';
const RHYTHM = '4/4 | q q h | e e e e q rq | w';
const BROKEN = '4/4 | q q q | h h';

function markdownEditor() {
  return buildEditor(
    BaseExtension,
    HeadingExtension,
    CodeBlocksExtension,
    NotationExtension,
    MarkdownExtension
  );
}

/** Reads Markdown into a new editor and writes it out again. */
function roundTrip(markdown: string): string {
  const editor = markdownEditor();
  importMarkdown(editor, markdown);
  return exportMarkdown(editor);
}

const DOCUMENT = [
  '# Practice, week 3',
  'Clap this **first**:',
  `\`\`\`notation rhythm\n${RHYTHM}\n\`\`\``,
  'Then play it:',
  `\`\`\`notation\n${MELODY}\n\`\`\``,
  'And some code:',
  '```js\nconst a = 1;\n```',
].join('\n\n');

describe('a notation block in Markdown', () => {
  it('contributes its transformer to the Markdown extension, ahead of the stock ones', () => {
    const transformers = getMarkdownTransformers(markdownEditor());

    expect(transformers[0]).toBe(NOTATION_TRANSFORMER);
    expect(transformers.length).toBeGreaterThan(1);
  });

  it('is read from a fenced notation block, with its view, and other code blocks stay code', () => {
    const editor = markdownEditor();
    importMarkdown(editor, DOCUMENT);

    expect(blocks(editor)).toEqual([
      'heading: Practice, week 3',
      'paragraph: Clap this first:',
      `notation[rhythm]: ${RHYTHM}`,
      'paragraph: Then play it:',
      `notation: ${MELODY}`,
      'paragraph: And some code:',
      'code: const a = 1;',
    ]);
  });

  it('round-trips a document with notation to the same Markdown', () => {
    const once = roundTrip(DOCUMENT);

    expect(once).toBe(DOCUMENT);
    expect(roundTrip(once)).toBe(once);
  });

  it('keeps a source that spans lines, with its blank lines and spacing, as written', () => {
    const markdown = [
      '```notation staff',
      '4/4 bass |',
      '',
      '  C3:h   G2:h |',
      'A2:q E2:q F2:h | G2:w',
      '```',
    ].join('\n');

    expect(roundTrip(markdown)).toBe(markdown);
    const editor = markdownEditor();
    importMarkdown(editor, markdown);
    const source = read(editor, () => {
      const node = $getRoot().getFirstChild();
      return $isNotationNode(node) ? node.getSource() : null;
    });
    expect(source).toBe('4/4 bass |\n\n  C3:h   G2:h |\nA2:q E2:q F2:h | G2:w');
    expect(readNotation(source ?? '')).toMatchObject({ ok: true, view: 'staff' });
  });

  it('keeps a block that does not parse as its text, and writes it back unchanged', () => {
    const markdown = ['Before.', `\`\`\`notation\n${BROKEN}\n\`\`\``, 'After.'].join('\n\n');
    const editor = markdownEditor();
    importMarkdown(editor, markdown);

    expect(blocks(editor)).toEqual([
      'paragraph: Before.',
      `notation: ${BROKEN}`,
      'paragraph: After.',
    ]);
    expect(readNotation(BROKEN)).toEqual({
      ok: false,
      message: 'bar 1: adds up to 3/4, not 1/1',
      bar: 1,
    });
    expect(exportMarkdown(editor)).toBe(markdown);
  });

  it('keeps text that is no music at all, and an empty block', () => {
    for (const body of ['Not music, just words.', '| | |', '']) {
      const markdown = body === '' ? '```notation\n```' : `\`\`\`notation\n${body}\n\`\`\``;
      expect(roundTrip(markdown), body).toBe(markdown);
    }
  });

  it('runs an unclosed block to the end of the text, and closes it when written', () => {
    expect(roundTrip(`Intro.\n\n\`\`\`notation\n${RHYTHM}`)).toBe(
      `Intro.\n\n\`\`\`notation\n${RHYTHM}\n\`\`\``
    );
  });

  it('writes a fence the source cannot close', () => {
    const source = 'q q\n```\nh';

    expect(formatNotationMarkdown(source)).toBe('````notation\nq q\n```\nh\n````');
    const markdown = formatNotationMarkdown(source);
    expect(roundTrip(markdown)).toBe(markdown);
  });

  it('writes a fence a source with Windows line ends cannot close', () => {
    const source = 'q q h\r\n```\r\nh';
    const markdown = formatNotationMarkdown(source);

    expect(markdown).toBe('````notation\nq q h\r\n```\r\nh\n````');
    const editor = markdownEditor();
    importMarkdown(editor, markdown);
    expect(blocks(editor)).toEqual([`notation: ${source}`]);
    expect(exportMarkdown(editor)).toBe(markdown);
  });

  it('leaves a fence with other words after notation to the code block', () => {
    const editor = markdownEditor();
    importMarkdown(editor, '```notation-old\nq q h\n```');

    expect(blocks(editor)).toEqual(['code: q q h']);
  });

  it('is plain code in an editor without the notation extension', () => {
    const editor = buildEditor(BaseExtension, CodeBlocksExtension, MarkdownExtension);
    importMarkdown(editor, `\`\`\`notation\n${RHYTHM}\n\`\`\``);

    expect(blocks(editor)).toEqual([`code: ${RHYTHM}`]);
  });
});
