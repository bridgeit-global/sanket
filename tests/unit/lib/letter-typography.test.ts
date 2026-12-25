import { describe, expect, it } from 'vitest';
import { getDefaultTemplateHtml } from '@/lib/letters/default-template-html';
import {
  DEFAULT_LETTER_TYPOGRAPHY,
  applyLetterTypography,
  readLetterTypography,
} from '@/lib/letters/typography';

describe('letter typography', () => {
  it.each(['en', 'mr'] as const)('round-trips on built-in %s templates', (locale) => {
    for (const type of ['general', 'medical-assistance', 'fees'] as const) {
      const template = getDefaultTemplateHtml(type, locale);
      expect(readLetterTypography(template)).toEqual(DEFAULT_LETTER_TYPOGRAPHY);
      const chosen = { fontSizePx: 19, lineHeight: 1.05 };
      const html = applyLetterTypography(template, chosen);
      expect(readLetterTypography(html)).toEqual(chosen);
      expect(applyLetterTypography(html, chosen)).toBe(html);
    }
  });

  it('replaces only size and spacing', () => {
    expect(
      applyLetterTypography(
        '<div class="letter-content" style="font-size:14px;color: #000;line-height:1.55"><p style="font-size: 12px">x</p></div>',
        { fontSizePx: 16, lineHeight: 1.25 },
      ),
    ).toBe(
      '<div class="letter-content" style="color: #000; font-size: 16px; line-height: 1.25;"><p style="font-size: 12px">x</p></div>',
    );
  });

  it('handles templates with no style or no letter-content', () => {
    const chosen = { fontSizePx: 20, lineHeight: 1 };
    for (const html of ['<div class="letter-content">x</div>', '<p>x</p>']) {
      expect(readLetterTypography(applyLetterTypography(html, chosen))).toEqual(chosen);
    }
  });

  it('keeps the size an older letter was saved with', () => {
    expect(
      readLetterTypography(
        '<div class="letter-content" style="font-size: 14px; line-height: 1.55;">x</div>',
      ),
    ).toEqual({ fontSizePx: 14, lineHeight: 1.55 });
  });
});
