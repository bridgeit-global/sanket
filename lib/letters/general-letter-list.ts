import { toWesternDigits } from '@/lib/locale-digits';

/**
 * Numbered lists on a general letter: references (संदर्भ) and enclosures (सोबत).
 * Stored as one item per line, so letters saved with a single line still read.
 */

/** Form rows, blank ones included. There is always at least one row. */
export function letterListRows(raw: string | undefined): string[] {
  return (raw ?? '').replace(/\r\n?/g, '\n').split('\n');
}

/** A number typed in front of an item, such as "१. " or "2) ". */
const ITEM_NUMBER_RE = /^\s*\(?([0-9०-९]{1,2})[.)]\s+/;

/**
 * Split "१. … २. … ३. …" typed on one line. Only numbers that run 1, 2, 3 in
 * order and stand apart from the text count, so dates are left alone.
 */
function splitInlineNumbering(line: string): string[] {
  const first = line.match(ITEM_NUMBER_RE);
  if (!first || toWesternDigits(first[1]) !== '1') return [line];

  const items: string[] = [];
  let start = first[0].length;
  let expected = 2;
  for (const match of line.matchAll(/\s\(?([0-9०-९]{1,2})[.)]\s+/g)) {
    if (match.index < start || Number(toWesternDigits(match[1])) !== expected) {
      continue;
    }
    items.push(line.slice(start, match.index));
    start = match.index + match[0].length;
    expected += 1;
  }
  if (items.length === 0) return [line];
  items.push(line.slice(start));
  return items;
}

/**
 * Items to print, without blanks. Typed numbers are dropped when there are
 * several items, because the letter numbers them itself.
 */
export function letterListItems(raw: string | undefined): string[] {
  const items = letterListRows(raw)
    .flatMap(splitInlineNumbering)
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length <= 1) return items;
  return items.map((item) => item.replace(ITEM_NUMBER_RE, '').trim()).filter(Boolean);
}
