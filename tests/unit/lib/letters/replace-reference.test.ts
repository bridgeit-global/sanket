import { describe, expect, it } from 'vitest';
import { replaceReferenceInHtml } from '@/lib/letters/replace-reference';

describe('replaceReferenceInHtml', () => {
  it('changes the reference and leaves the same digits elsewhere', () => {
    const html =
      '<div>संदर्भ क्र. <span class="var">DO</span>/<span class="var">१५</span></div><p>१५० यंत्रे, १५ दिवस, दि. ०१/१५/२०२६</p>';
    expect(replaceReferenceInHtml(html, 'DO', '१५', 16)).toBe(
      html.replace('<span class="var">१५</span>', '<span class="var">१६</span>'),
    );
  });

  it('handles a plain reference in English', () => {
    expect(replaceReferenceInHtml('<p>No. DO/15</p><p>150 of 15</p>', 'DO', '15', 16)).toBe(
      '<p>No. DO/16</p><p>150 of 15</p>',
    );
  });

  it('does nothing when the number is unchanged', () => {
    expect(replaceReferenceInHtml('<p>DO/15</p>', 'DO', '15', 15)).toBe('<p>DO/15</p>');
  });
});
