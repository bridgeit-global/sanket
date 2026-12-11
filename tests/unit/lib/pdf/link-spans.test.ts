import { findPdfLinkSpans } from '@/lib/pdf/link-spans';

describe('findPdfLinkSpans', () => {
  it('matches https and www URLs and strips trailing punctuation', () => {
    const spans = findPdfLinkSpans(
      'See https://maps.google.com/abc, and www.example.com/path.',
    );
    expect(spans).toEqual([
      {
        kind: 'url',
        text: 'https://maps.google.com/abc',
        href: 'https://maps.google.com/abc',
        start: 4,
        end: 31,
      },
      {
        kind: 'url',
        text: 'www.example.com/path',
        href: 'https://www.example.com/path',
        start: 37,
        end: 57,
      },
    ]);
  });

  it('matches Indian mobiles with +91, spaces, or dashes', () => {
    const spans = findPdfLinkSpans('Call +91 98765-43210 or 9876543210 today');
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({
      kind: 'tel',
      text: '+91 98765-43210',
      href: 'tel:+919876543210',
    });
    expect(spans[1]).toMatchObject({
      kind: 'tel',
      text: '9876543210',
      href: 'tel:+919876543210',
    });
  });

  it('does not treat clock times or short serials as phones', () => {
    expect(findPdfLinkSpans('Meeting at 10:30 AM — serial 12')).toEqual([]);
    expect(findPdfLinkSpans('Room 1234')).toEqual([]);
  });

  it('prefers URL when a phone-like digit run sits inside a URL', () => {
    const spans = findPdfLinkSpans(
      'Open https://example.com/u/9876543210/now',
    );
    expect(spans).toHaveLength(1);
    expect(spans[0]?.kind).toBe('url');
    expect(spans[0]?.href).toBe('https://example.com/u/9876543210/now');
  });

  it('rejects numbers that do not start with 6–9 after normalization', () => {
    expect(findPdfLinkSpans('Landline 02212345678')).toEqual([]);
  });

  it('dials Devanagari mobiles as English tel links and keeps the written text', () => {
    const spans = findPdfLinkSpans(
      'संपर्क +९१ ९८७६५-४३२१० किंवा ९८७६५४३२१०',
    );
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({
      kind: 'tel',
      text: '+९१ ९८७६५-४३२१०',
      href: 'tel:+919876543210',
    });
    expect(spans[1]).toMatchObject({
      kind: 'tel',
      text: '९८७६५४३२१०',
      href: 'tel:+919876543210',
    });
  });

  it('does not treat Devanagari clock times as phones', () => {
    expect(findPdfLinkSpans('वेळ १०:३० वाजता')).toEqual([]);
  });
});
