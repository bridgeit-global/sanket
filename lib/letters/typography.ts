/** Text size and line spacing of a letter, stored in its `.letter-content` style. */
export type LetterTypography = {
  fontSizePx: number;
  lineHeight: number;
};

export const LETTER_FONT_SIZES_PX = [15, 16, 17, 18, 19, 20];

export const LETTER_LINE_HEIGHTS = [
  1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.43, 1.45, 1.5,
];

/** Same as 10pt single-spaced Sakal Marathi in Word. */
export const DEFAULT_LETTER_TYPOGRAPHY: LetterTypography = {
  fontSizePx: 15,
  lineHeight: 1.43,
};

/** What saved letters without their own size have always printed with. */
export const UNSIZED_LETTER_TYPOGRAPHY: LetterTypography = {
  fontSizePx: 16,
  lineHeight: 1.25,
};

const LETTER_CONTENT_TAG =
  /<div\b[^>]*\bclass="(?:[^"]*\s)?letter-content(?:\s[^"]*)?"[^>]*>/i;
const STYLE_ATTRIBUTE = /\sstyle="([^"]*)"/i;

/** Typography a rendered letter already carries. */
export function readLetterTypography(html: string): LetterTypography {
  const tag = html.match(LETTER_CONTENT_TAG)?.[0] ?? '';
  const style = tag.match(STYLE_ATTRIBUTE)?.[1] ?? '';
  const fontSize = style.match(/(?:^|;)\s*font-size:\s*(\d+(?:\.\d+)?)px\s*(?:;|$)/i);
  const lineHeight = style.match(/(?:^|;)\s*line-height:\s*(\d+(?:\.\d+)?)\s*(?:;|$)/i);
  return {
    fontSizePx: fontSize
      ? Number(fontSize[1])
      : UNSIZED_LETTER_TYPOGRAPHY.fontSizePx,
    lineHeight: lineHeight
      ? Number(lineHeight[1])
      : UNSIZED_LETTER_TYPOGRAPHY.lineHeight,
  };
}

/** Set the letter's text size and line spacing, replacing the template's own. */
export function applyLetterTypography(
  html: string,
  { fontSizePx, lineHeight }: LetterTypography,
): string {
  const declarations = `font-size: ${fontSizePx}px; line-height: ${lineHeight.toFixed(2)};`;
  // Stored copies of the built-in templates pin the title to the old body size.
  const scalable = html.replace(
    /(\.letter-title\s*\{[^}]*?font-size:\s*)16px/g,
    '$11em',
  );
  if (!LETTER_CONTENT_TAG.test(scalable)) {
    return `<div class="letter-content" style="${declarations}">${scalable}</div>`;
  }
  return scalable.replace(LETTER_CONTENT_TAG, (tag) => {
    const style = tag.match(STYLE_ATTRIBUTE)?.[1];
    if (style === undefined) {
      return tag.replace(/>$/, () => ` style="${declarations}">`);
    }
    const kept = style
      .replace(/(^|;)\s*(?:font-size|line-height)\s*:[^;]*(?=;|$)/gi, '$1')
      .replace(/;(?:\s*;)+/g, ';')
      .replace(/^[\s;]+|[\s;]+$/g, '');
    return tag.replace(
      STYLE_ATTRIBUTE,
      () => ` style="${kept ? `${kept}; ` : ''}${declarations}"`,
    );
  });
}

/** Offered values, plus the current one when an older letter uses another. */
export function withCurrentOption(options: number[], current: number): number[] {
  return options.includes(current)
    ? options
    : [...options, current].sort((a, b) => a - b);
}
