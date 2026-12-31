import { describe, expect, it } from 'vitest';
import {
  canonicalDraft,
  draftParagraphs,
  pickDraftFields,
  replaceDraftParagraph,
  replaceDraftParagraphs,
} from '@/lib/ai-draft/content';
import { findUnsupportedFacts } from '@/lib/ai-draft/fact-check';
import { applySources } from '@/lib/ai-draft/source-lines';
import { PrivateNumberMask } from '@/lib/ai/mask-private';

describe('private numbers', () => {
  it.each([
    'Aadhaar 1234 5678 9012',
    'आधार १२३४ ५६७८ ९०१२',
    'PAN ABCDE1234F',
    'खाते क्रमांक १२३४५६७८९०१',
    'Account No. 123456789',
    'Call 98765 43210',
  ])('hides and restores %s', (text) => {
    const mask = new PrivateNumberMask();
    const hidden = mask.mask(text);
    expect(hidden).toContain('[[PRIVATE_A]]');
    expect(hidden).not.toMatch(/[0-9०-९]{4}/);
    expect(mask.unmask(hidden)).toBe(text);
  });

  it('keeps ordinary letter numbers', () => {
    const text = 'पत्र क्र. DO/1024, दि. 15/12/2026, CTS 617, रु. 25,00,000';
    expect(new PrivateNumberMask().mask(text)).toBe(text);
  });
});

describe('fact check', () => {
  it('accepts supplied facts in either script and format', () => {
    expect(
      findUnsupportedFacts('दि. ०५/१२/२०२६ रोजी १५० घरे, रु. २५,००,०००', [
        '5/12/2026: 150 houses, 2500000',
      ]),
    ).toEqual([]);
  });

  it('lists invented numbers and authorities', () => {
    const items = findUnsupportedFacts('शासन निर्णयानुसार १५ दिवसांत', ['रस्ता दुरुस्ती']);
    expect(items.map((item) => item.kind).sort()).toEqual(['number', 'source']);
  });
});

describe('draft content', () => {
  const base = replaceDraftParagraphs(pickDraftFields({ subject: 'S' }), ['one', 'two', 'three']);

  it('changes only the chosen paragraph', () => {
    expect(draftParagraphs(replaceDraftParagraph(base, 1, 'new'))).toEqual(['one', 'new', 'three']);
  });

  it('notices any change in what was approved', () => {
    expect(canonicalDraft(base)).toBe(canonicalDraft(pickDraftFields({ ...base })));
    expect(canonicalDraft({ ...base, toName: 'X' })).not.toBe(canonicalDraft(base));
    expect(canonicalDraft(replaceDraftParagraph(base, 0, 'One'))).not.toBe(canonicalDraft(base));
  });

  it('lists references by date and does not repeat them', () => {
    const sources = [
      { date: '2026-12-02', refNo: 'B/2', subject: 'Later', role: 'both' as const },
      { date: '2026-01-05', refNo: 'A/1', subject: 'Earlier', role: 'reference' as const },
      { date: '2026-01-01', refNo: 'C/3', subject: 'Hidden', role: 'background' as const },
    ];
    const once = applySources(base, sources, 'en');
    expect(once.sandarbh.split('\n').map((line) => line.split(': ')[1])).toEqual(['Earlier', 'Later']);
    expect(once.belowSignature).toContain('Later');
    expect(applySources(once, sources, 'en')).toEqual(once);
  });
});
