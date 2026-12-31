import { toLocaleDigits } from '@/lib/locale-digits';
import type { SourceRole } from './options';

type Source = { date: string; refNo: string | null; subject: string; role: SourceRole };

/** Printed line for a letter. Built by eOffice, so the number is never invented. */
export function sourceLine(source: Omit<Source, 'role'>, locale: 'mr' | 'en'): string {
  const [year, month, day] = source.date.slice(0, 10).split('-');
  const date = toLocaleDigits(`${day}/${month}/${year}`, locale);
  const subject = source.subject.replace(/\s+/g, ' ').trim();
  if (locale === 'en') {
    return `${source.refNo ? `Letter No. ${source.refNo} dated ${date}` : `Letter dated ${date}`}: ${subject}`;
  }
  return `${source.refNo ? `पत्र क्र. ${toLocaleDigits(source.refNo, 'mr')}, दि. ${date}` : `दि. ${date} रोजीचे पत्र`} - ${subject}`;
}

function mergeLines(existing: string, added: string[]): string {
  const lines = existing.split('\n').map((line) => line.trim()).filter(Boolean);
  for (const line of added) if (!lines.includes(line)) lines.push(line);
  return lines.join('\n');
}

/** Add selected letters to the reference and enclosure lists, oldest first. */
export function applySources<T extends { sandarbh: string; belowSignature: string }>(
  fields: T,
  sources: Source[],
  locale: 'mr' | 'en',
): T {
  const ordered = [...sources].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const pick = (...roles: SourceRole[]) =>
    ordered.filter((s) => roles.includes(s.role)).map((s) => sourceLine(s, locale));
  return {
    ...fields,
    sandarbh: mergeLines(fields.sandarbh, pick('reference', 'both')),
    belowSignature: mergeLines(fields.belowSignature, pick('enclosure', 'both')),
  };
}
