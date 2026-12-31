import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import mr from '@/messages/mr.json';
import { checkStatements, dateText, type SourceRecord } from '@/lib/secretary/statements';

const record = (key: string, text: string): SourceRecord => ({
  key,
  kind: 'letter',
  id: key,
  label: key,
  text,
  href: '/',
});
const records = [
  record('L1', `Letter sent on ${dateText('2026-12-29')}\nNumber: VIP/589`),
  record('C1', 'Count made by eOffice: 80 letters match'),
];

describe('AI secretary statements', () => {
  it('throws away a statement with no real record behind it', () => {
    const { statements, dropped } = checkStatements(
      [
        { text: 'Sent on 29/12/2026.', sources: ['[L1]', 'L1'] },
        { text: 'Approved last week.', sources: ['L9'] },
        { text: 'Everything is fine.', sources: [] },
      ],
      records,
    );
    expect(statements).toEqual([{ text: 'Sent on 29/12/2026.', sources: ['L1'], unsupported: [] }]);
    expect(dropped).toBe(2);
  });

  it('accepts a date in words or Marathi digits', () => {
    const { statements } = checkStatements(
      [
        { text: 'Sent on 29 December 2026.', sources: ['L1'] },
        { text: 'पत्र २९/१२/२०२६ रोजी पाठवले.', sources: ['L1'] },
      ],
      records,
    );
    expect(statements.every((item) => item.unsupported.length === 0)).toBe(true);
  });

  it('flags a number that the cited record does not contain', () => {
    const { statements } = checkStatements(
      [
        { text: '81 letters are pending.', sources: ['C1'] },
        { text: '80 letters are pending.', sources: ['L1'] },
      ],
      records,
    );
    expect(statements.map((item) => item.unsupported)).toEqual([['81'], ['80']]);
  });

  it('has every label in both languages', () => {
    const keys = (value: object, prefix = ''): string[] =>
      Object.entries(value).flatMap(([key, child]) =>
        typeof child === 'object' ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
      );
    expect(keys(mr.secretary)).toEqual(keys(en.secretary));
  });
});
