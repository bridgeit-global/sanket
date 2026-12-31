import { findUnsupportedFacts } from '@/lib/ai-draft/fact-check';

export type RecordKind = 'letter' | 'follow_up' | 'project' | 'programme' | 'count';

/** One record given to the AI. `key` is how a statement points to it. */
export type SourceRecord = {
  key: string;
  kind: RecordKind;
  id: string;
  label: string;
  text: string;
  href: string;
};

export type Statement = {
  text: string;
  sources: string[];
  /** Numbers and dates that are not in the cited records. */
  unsupported: string[];
};

/**
 * Keep only statements that point to a record we supplied, and flag any number
 * the cited records do not contain.
 */
export function checkStatements(
  statements: Array<{ text: string; sources: string[] }>,
  records: SourceRecord[],
): { statements: Statement[]; dropped: number } {
  const byKey = new Map(records.map((record) => [record.key, record]));
  const kept: Statement[] = [];
  for (const statement of statements) {
    const sources = [...new Set(statement.sources.map((key) => key.replace(/[[\]\s]/g, '')))].filter(
      (key) => byKey.has(key),
    );
    const text = statement.text.replace(/\s*\[[A-Z]\d+(?:,\s*[A-Z]\d+)*\]/g, '').trim();
    if (sources.length === 0 || !text) continue;
    const cited = sources.map((key) => byKey.get(key)?.text ?? '');
    kept.push({
      text,
      sources,
      unsupported: findUnsupportedFacts(text, cited)
        .filter((item) => item.kind === 'number')
        .map((item) => item.text),
    });
  }
  return { statements: kept, dropped: statements.length - kept.length };
}

export const recordBlock = (records: SourceRecord[]) =>
  records.map((record) => `<record key="${record.key}">\n${record.text}\n</record>`).join('\n');

/** 2027-02-14 also as words, so a statement may write the date either way. */
export function dateText(date: string | null): string {
  if (!date) return '';
  const words = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${date.split('-').reverse().join('/')} (${words})`;
}
