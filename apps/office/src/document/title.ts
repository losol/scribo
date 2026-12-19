/** The longest title a document has, in characters (code points). */
export const MAX_TITLE = 200;

/** A text without surrogates that have lost their other half, which no JSON store keeps as they are. */
function withoutLoneSurrogates(text: string): string {
  let kept = '';
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        kept += text.slice(index, index + 2);
        index++;
      }
    } else if (!(code >= 0xdc00 && code <= 0xdfff)) kept += text.charAt(index);
  }
  return kept;
}

/**
 * A title as a store keeps it: one line, control characters and runs of
 * spaces made single spaces, trimmed, and cut to {@link MAX_TITLE}.
 *
 * A store on a server cleans a title its own way, and `httpStore` sends
 * titles cleaned like this so that what comes back is what was sent (it knows
 * its own save again by that, when an answer was lost). The rule is civitas'
 * (`officeTitle` in its models), copied because this app imports nothing of
 * civitas; a test there holds the two together. Another host with another
 * rule costs nothing but that one recognition.
 */
export function documentTitle(raw: string): string {
  const line = withoutLoneSurrogates(raw)
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .trim();
  return [...line].slice(0, MAX_TITLE).join('').trim();
}
