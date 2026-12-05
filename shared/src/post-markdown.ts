/**
 * A Post's body is Markdown (#84), but a Post may only use bold, italic, bulleted and numbered lists, and links.
 * Before display, anything else Markdown would turn into structure is escaped back to the text it was written as.
 * That keeps Posts written before rich text looking as they did ("# Lost keys" stays a line, not a heading), and
 * keeps images and HTML out of Posts however the body was written.
 */
export function postMarkdown(body: string): string {
  return body
    .split('\n')
    .map((line) =>
      line
        // Headings: "# Lost keys"
        .replace(/^(\s{0,3})(#{1,6})(?=\s|$)/, '$1\\$2')
        // Quotes: "> she said"
        .replace(/^(\s{0,3})>/, '$1\\>')
        // Horizontal rules and setext heading underlines: "---", "===", "***", "___"
        .replace(/^(\s{0,3})([-=*_])(?=(\s*\2){2,}\s*$)/, '$1\\$2')
        // "~~~" code fences ("```" ones are covered by escaping every backtick below)
        .replace(/^(\s{0,3})(~{3,})/, '$1\\$2'),
    )
    .join('\n')
    // Inline code
    .replace(/`/g, '\\`')
    // Images: "![alt](url)" becomes the link "[alt](url)" after a literal "!"
    .replace(/!\[/g, '\\![')
    // Raw HTML and autolinks
    .replace(/</g, '&lt;');
}

/** Only web links in a Post open: never "javascript:", "tel:", app links and the like. */
export function isWebLink(url: string): boolean {
  return /^https?:\/\/\S+$/i.test(url.trim());
}

const EMPHASIS = /(^|[\s(])(\*\*|__|\*|_)(\S(?:.*?\S)?)\2(?=$|[\s.,!?;:)])/gm;

/**
 * A Post's text for a one-line preview, such as a search result (#89): its formatting removed, so no "**" or "- "
 * shows, links reduced to their text, and lines joined with spaces.
 */
export function postPlainText(body: string): string {
  return body
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    // Bold and italic around whole words only, so "2*3*4" and "snake_case" stay as written. Twice, for "***both***".
    .replace(EMPHASIS, '$1$3')
    .replace(EMPHASIS, '$1$3')
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|$&])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
