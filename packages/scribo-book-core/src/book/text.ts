/**
 * A text's words alone: Markdown's marks for bold, italic, code and links
 * taken out, a link kept as its text. Line breaks stay. Not a Markdown
 * parser: it knows the inline marks a slot's editor can make.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/gs, '$2')
    .replace(/(^|[^\\*\w])\*(?!\s)(.+?)(?<!\s)\*/gs, '$1$2')
    .replace(/(^|[^\\\w])_(?!\s)(.+?)(?<!\s)_(?!\w)/gs, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\([\\`*_[\](){}#+\-.!>~|])/g, '$1')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

/** A text's words on one line, for a title or a label. */
export function oneLine(markdown: string): string {
  return plainText(markdown).replace(/\s+/g, ' ').trim();
}

/** True when a text has inline marks that a page cannot set yet. */
export function hasMarks(markdown: string): boolean {
  return (
    plainText(markdown) !==
    markdown
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+$/gm, '')
      .trim()
  );
}

/** A stretch of a paragraph set one way, or a line break. */
export type TextRun =
  | {
      text: string;
      bold?: true;
      italic?: true;
      code?: true;
      /** The address of a link, as written. A renderer decides which addresses it follows. */
      href?: string;
    }
  | { break: true };

export interface TextParagraph {
  runs: TextRun[];
}

type Marks = Omit<Extract<TextRun, { text: string }>, 'text'>;

const ESCAPE = /\\([\\`*_[\](){}#+\-.!>~|])/y;
const CODE = /`([^`]+)`/y;
const IMAGE = /!\[([^\]]*)\]\([^)]*\)/y;
const LINK = /\[([^\]]*)\]\(\s*([^)\s]*)(?:\s+"[^"]*")?\s*\)/y;
const BOLD = /(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/y;
const ITALIC_STAR = /\*(?=\S)([\s\S]+?)(?<=\S)\*/y;
const ITALIC_LINE = /_(?=\S)([\s\S]+?)(?<=\S)_(?!\w)/y;

/** A mark that may open at a character: its pattern, and what a match adds. */
interface Rule {
  opens: string;
  pattern: RegExp;
  /** Not after a letter or a digit: an underscore inside a word is not a mark. */
  notInWord?: true;
  /** Text to add to the plain run being gathered. */
  plain?: (match: RegExpExecArray) => string;
  /** Text to set with more marks. */
  inner?: (match: RegExpExecArray, marks: Marks) => { text: string; marks: Marks };
  /** A run that is taken as it is. */
  run?: (match: RegExpExecArray, marks: Marks) => Extract<TextRun, { text: string }>;
}

const RULES: Rule[] = [
  { opens: '\\', pattern: ESCAPE, plain: (match) => match[1] ?? '' },
  {
    opens: '`',
    pattern: CODE,
    run: (match, marks) => ({ text: match[1] ?? '', ...marks, code: true }),
  },
  { opens: '!', pattern: IMAGE, plain: (match) => match[1] ?? '' },
  {
    opens: '[',
    pattern: LINK,
    inner: (match, marks) => ({
      text: match[1] ?? '',
      marks: match[2] ? { ...marks, href: match[2] } : marks,
    }),
  },
  ...['*', '_'].map(
    (opens): Rule => ({
      opens,
      pattern: BOLD,
      inner: (match, marks) => ({ text: match[2] ?? '', marks: { ...marks, bold: true } }),
    })
  ),
  {
    opens: '*',
    pattern: ITALIC_STAR,
    inner: (match, marks) => ({ text: match[1] ?? '', marks: { ...marks, italic: true } }),
  },
  {
    opens: '_',
    pattern: ITALIC_LINE,
    notInWord: true,
    inner: (match, marks) => ({ text: match[1] ?? '', marks: { ...marks, italic: true } }),
  },
];

/** The runs of one paragraph's text, with the marks that are open round it. */
function runsOf(text: string, marks: Marks, out: TextRun[]): void {
  let plain = '';
  const flush = () => {
    if (plain) push(out, { text: plain, ...marks });
    plain = '';
  };
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === '\n') {
      plain = plain.replace(/[ \t]+$/, '');
      flush();
      out.push({ break: true });
      index += 1;
      continue;
    }
    const inWord = index > 0 && /\w/.test(text.charAt(index - 1));
    let taken = 0;
    for (const rule of RULES) {
      if (rule.opens !== char || (rule.notInWord && inWord)) continue;
      rule.pattern.lastIndex = index;
      const match = rule.pattern.exec(text);
      if (!match) continue;
      if (rule.plain) {
        plain += rule.plain(match);
      } else {
        flush();
        if (rule.run) push(out, rule.run(match, marks));
        const inner = rule.inner?.(match, marks);
        if (inner) runsOf(inner.text, inner.marks, out);
      }
      taken = match[0].length;
      break;
    }
    if (taken === 0) {
      plain += char;
      taken = 1;
    }
    index += taken;
  }
  flush();
}

/** Adds a run, joined to the one before it when the two are set the same way. */
function push(out: TextRun[], run: Extract<TextRun, { text: string }>): void {
  const last = out[out.length - 1];
  if (
    last &&
    'text' in last &&
    last.bold === run.bold &&
    last.italic === run.italic &&
    last.code === run.code &&
    last.href === run.href
  ) {
    last.text += run.text;
  } else {
    out.push(run);
  }
}

/**
 * A slot's text as paragraphs of runs: what a renderer sets. Paragraphs are
 * parted by a blank line, a line break is a break, and the inline marks are
 * bold, italic, code and links. Like {@link plainText} it is not a Markdown
 * parser: block marks (a `#`, a `-`, a `>`) stay as they are written, since a
 * slot's role says what the text is.
 */
export function readText(markdown: string): TextParagraph[] {
  return markdown
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) => line.replace(/(?:[ \t]+|\\)$/, ''))
        .join('\n')
        .trim()
    )
    .filter((paragraph) => paragraph !== '')
    .map((paragraph) => {
      const runs: TextRun[] = [];
      runsOf(paragraph, {}, runs);
      return { runs };
    });
}
