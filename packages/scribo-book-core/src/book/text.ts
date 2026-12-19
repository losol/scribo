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
