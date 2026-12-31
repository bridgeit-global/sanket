import { toLocaleDigits, toWesternDigits } from '@/lib/locale-digits';
import { formatReference } from '@/lib/letters/reference-sequence';

/**
 * Put the saved reference number into rendered letter HTML.
 *
 * Only the printed reference changes: "DO/15", or the prefix and number in
 * their own tags. The same digits elsewhere (amounts, dates, "150 machines")
 * must stay as written.
 */
export function replaceReferenceInHtml(
  html: string,
  prefix: string,
  oldNumber: string,
  newNumber: number,
): string {
  const old = toWesternDigits(oldNumber).replace(/\D/g, '');
  if (!old || Number(old) === newNumber) return html;
  const next = String(newNumber);
  const either = `(${old}|${toLocaleDigits(old, 'mr')})(?![0-9०-९/])`;

  const swap = (_match: string, before: string, digits: string) =>
    // Keep the digits the letter was printed in.
    `${before}${digits === old ? next : toLocaleDigits(next, 'mr')}`;

  // <span>DO</span>/<span>15</span>, or a printed prefix label: "अ.शा./१५".
  let result = html.replace(
    new RegExp(`((?<![0-9०-९<])/(?:\\s*<[^>]*>)*\\s*)${either}`, 'u'),
    swap,
  );
  const oldFull = formatReference(prefix, old);
  if (prefix && oldFull) {
    result = result.replace(
      new RegExp(`(${oldFull.slice(0, -old.length).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})${either}`, 'gu'),
      swap,
    );
  }
  return result;
}
