import type { DraftLetterLanguage } from '@/lib/draft-letters/types';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toLocaleDigits(value: string, language: DraftLetterLanguage): string {
  if (language === 'en') return value;
  return value.replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
}

/** Format `yyyy-MM-dd` as DD/MM/YYYY for letter preview. */
export function formatLetterDateDisplay(
  ymd: string,
  language: DraftLetterLanguage,
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd;
  const display = `${m[3]}/${m[2]}/${m[1]}`;
  return toLocaleDigits(display, language);
}

export function formatProvisionalOutwardNumber(
  prefix: string,
  seq: number,
  language: DraftLetterLanguage,
): string {
  const num = String(seq);
  return `${prefix}/${toLocaleDigits(num, language)}`;
}