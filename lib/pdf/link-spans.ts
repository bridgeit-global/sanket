import {
  isValidIndianMobile,
  normalizeIndianMobileDigits,
} from '@/lib/indian-mobile';

export type PdfLinkKind = 'url' | 'tel';

export type PdfLinkSpan = {
  kind: PdfLinkKind;
  /** Exact substring as it appears in the source text (for selection/copy). */
  text: string;
  /** Absolute URI for the PDF link annotation. */
  href: string;
  /** Inclusive start index in the source string. */
  start: number;
  /** Exclusive end index in the source string. */
  end: number;
};

/** http(s) or bare www. URLs; stops before common trailing punctuation. */
const URL_RE =
  /\b(?:https?:\/\/|www\.)[^\s<>"'()\[\]{}]+/gi;

/**
 * Indian mobile candidates: optional +91 / 91 / 0, then 10 digits starting 6–9.
 * Allows spaces or dashes between digit groups. Rejects times like 10:30 via
 * digit-normalization + isValidIndianMobile.
 */
const PHONE_RE =
  /(?:\+?91[\s-]*)?(?:0[\s-]*)?[6-9](?:[\s-]*\d){9}\b/g;

function trimUrlMatch(raw: string): string {
  return raw.replace(/[.,;:!?)]+$/g, '');
}

function toAbsoluteUrl(matched: string): string {
  const trimmed = trimUrlMatch(matched);
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function toTelHref(matched: string): string | null {
  const digits = normalizeIndianMobileDigits(matched);
  if (!isValidIndianMobile(digits)) return null;
  return `tel:+91${digits}`;
}

function overlaps(
  start: number,
  end: number,
  occupied: Array<{ start: number; end: number }>,
): boolean {
  return occupied.some((span) => start < span.end && end > span.start);
}

/**
 * Find URL and Indian-mobile spans in `text`.
 * URLs win overlapping ranges (matched first). Times like `10:30` are not phones.
 */
export function findPdfLinkSpans(text: string): PdfLinkSpan[] {
  if (!text) return [];

  const spans: PdfLinkSpan[] = [];
  const occupied: Array<{ start: number; end: number }> = [];

  URL_RE.lastIndex = 0;
  let urlMatch: RegExpExecArray | null = URL_RE.exec(text);
  while (urlMatch) {
    const raw = urlMatch[0] ?? '';
    const trimmed = trimUrlMatch(raw);
    const start = urlMatch.index;
    const end = start + trimmed.length;
    if (trimmed.length > 0 && !overlaps(start, end, occupied)) {
      spans.push({
        kind: 'url',
        text: trimmed,
        href: toAbsoluteUrl(trimmed),
        start,
        end,
      });
      occupied.push({ start, end });
    }
    urlMatch = URL_RE.exec(text);
  }

  PHONE_RE.lastIndex = 0;
  let phoneMatch: RegExpExecArray | null = PHONE_RE.exec(text);
  while (phoneMatch) {
    const raw = phoneMatch[0] ?? '';
    const start = phoneMatch.index;
    const end = start + raw.length;
    const href = toTelHref(raw);
    if (href && !overlaps(start, end, occupied)) {
      spans.push({
        kind: 'tel',
        text: raw,
        href,
        start,
        end,
      });
      occupied.push({ start, end });
    }
    phoneMatch = PHONE_RE.exec(text);
  }

  spans.sort((a, b) => a.start - b.start);
  return spans;
}
