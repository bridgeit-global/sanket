import type { LetterLocale } from '@/lib/letters/templates';
import type { LetterPaperSize } from '@/lib/letters/paper-size';

/**
 * Page layout shared by every letter, matching the office's Word format: one
 * 0.5in tab for the address, subject, references and paragraph indents.
 *
 * It is added when a letter is rendered, so templates saved in the database get
 * it too. The marker class keeps it off letters issued before it existed, whose
 * stored HTML must keep printing as it was.
 */
export const LETTER_LAYOUT_CLASS = 'letter-layout-word';

/** English labels ("Reference:") are wider than the 0.5in tab. */
const WIDE_LABEL_CLASS = 'letter-label-wide';

const LETTER_CONTENT_CLASS =
  /(<div\b[^>]*\bclass=")((?:[^"]*\s)?letter-content(?:\s[^"]*)?)("[^>]*>)/i;

const L = `.${LETTER_LAYOUT_CLASS}`;

// `!important` is only for properties that templates also set inline.
const LETTER_LAYOUT_CSS = `
${L}.letter-paper-a4 { padding-left: 20px; padding-right: 14px; }
${L} .top-row { margin-bottom: 8px; }
${L} .address, ${L} .recipient { margin-left: 48px; margin-bottom: 18px; }
${L} .subject { margin-bottom: 8px !important; padding-left: 0; gap: 0 !important; text-align: justify; }
${L} .subject + .subject { margin-top: 18px; }
${L} .subject-label { box-sizing: border-box; min-width: 48px; padding-right: 6px; }
${L}.${WIDE_LABEL_CLASS} .subject-label { min-width: 76px; }
${L} .subject-text { text-align: justify !important; }
${L} .paragraph { text-indent: 48px; }
${L} .below-signature { margin-top: 8px !important; }
`.trim();

function addClass(html: string, className: string): string {
  return html.replace(
    LETTER_CONTENT_CLASS,
    (tag, start: string, classes: string, end: string) =>
      classes.split(/\s+/).includes(className)
        ? tag
        : `${start}${classes} ${className}${end}`,
  );
}

export function hasLetterLayout(html: string): boolean {
  const classes = html.match(LETTER_CONTENT_CLASS)?.[2] ?? '';
  return classes.split(/\s+/).includes(LETTER_LAYOUT_CLASS);
}

/** Give a newly rendered letter the shared layout. */
export function applyLetterLayout(html: string, locale: LetterLocale): string {
  if (hasLetterLayout(html)) return html;
  const root = LETTER_CONTENT_CLASS.test(html)
    ? html
    : `<div class="letter-content">${html}</div>`;
  const marked = addClass(root, LETTER_LAYOUT_CLASS);
  const labelled = locale === 'en' ? addClass(marked, WIDE_LABEL_CLASS) : marked;
  return labelled.replace(
    LETTER_CONTENT_CLASS,
    (tag) => `${tag}\n  <style data-letter-layout="true">${LETTER_LAYOUT_CSS}</style>`,
  );
}

/**
 * A4 letters have wider side margins. The paper is picked per letter, so this
 * is set when the letter is shown or exported. Other letters are unchanged.
 */
export function withLetterPaperClass(
  html: string,
  paperSize: LetterPaperSize,
): string {
  return paperSize === 'a4' && hasLetterLayout(html)
    ? addClass(html, 'letter-paper-a4')
    : html;
}
