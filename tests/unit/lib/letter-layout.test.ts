import { describe, expect, it } from 'vitest';
import {
  applyLetterLayout,
  hasLetterLayout,
  withLetterPaperClass,
} from '@/lib/letters/letter-layout';
import {
  DEFAULT_LETTER_TYPOGRAPHY,
  applyLetterTypography,
  readLetterTypography,
} from '@/lib/letters/typography';

const ISSUED =
  '<div class="letter-content" style="font-size: 16px;"><p class="paragraph">x</p></div>';

describe('letter layout', () => {
  it('marks a rendered letter once', () => {
    const html = applyLetterLayout(ISSUED, 'mr');
    expect(hasLetterLayout(html)).toBe(true);
    expect(applyLetterLayout(html, 'mr')).toBe(html);
    expect(html.match(/data-letter-layout/g)).toHaveLength(1);
  });

  it('wraps a custom template that has no letter-content', () => {
    const html = applyLetterLayout('<p>x</p>', 'en');
    expect(hasLetterLayout(html)).toBe(true);
    expect(html).toContain('<p>x</p>');
  });

  it('leaves issued letters alone', () => {
    expect(hasLetterLayout(ISSUED)).toBe(false);
    expect(withLetterPaperClass(ISSUED, 'a4')).toBe(ISSUED);
  });

  it('widens side margins on A4 only', () => {
    const html = applyLetterLayout(ISSUED, 'mr');
    const a4 = withLetterPaperClass(html, 'a4');
    expect(a4).toMatch(/class="letter-content letter-layout-word letter-paper-a4"/);
    expect(withLetterPaperClass(a4, 'a4')).toBe(a4);
    expect(withLetterPaperClass(html, 'a5')).toBe(html);
    expect(withLetterPaperClass(html, 'b5')).toBe(html);
  });

  it('keeps the chosen size and spacing', () => {
    const html = applyLetterTypography(
      applyLetterLayout(ISSUED, 'mr'),
      DEFAULT_LETTER_TYPOGRAPHY,
    );
    expect(readLetterTypography(html)).toEqual(DEFAULT_LETTER_TYPOGRAPHY);
    expect(hasLetterLayout(html)).toBe(true);
  });
});
