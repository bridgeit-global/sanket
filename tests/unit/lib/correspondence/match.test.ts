import { describe, expect, it } from 'vitest';
import { citesReference, rateMatch } from '@/lib/correspondence/match';
import { assertNotMainDatabase, MAIN_SUPABASE_REF } from '@/lib/supabase/main-database-guard';

const candidate = {
  refNo: 'DO/15',
  date: '2026-12-05',
  sameMatter: false,
  sameProject: false,
  subjectSimilarity: 0,
  officeSimilarity: 0,
};

describe('related letters', () => {
  it('does not mistake a longer number for a citation', () => {
    expect(citesReference('see DO/15 dated', 'DO/15')).toBe(true);
    expect(citesReference('see DO/१५', 'DO/15')).toBe(true);
    expect(citesReference('see DO/150', 'DO/15')).toBe(false);
    expect(citesReference('15 days', '15')).toBe(false);
  });

  it('is only sure when the date is quoted too', () => {
    expect(rateMatch('DO/15 दि. ०५/१२/२०२६', candidate)?.strength).toBe('strong');
    expect(rateMatch('DO/15', candidate)?.strength).toBe('likely');
    expect(rateMatch('nothing', { ...candidate, officeSimilarity: 1 })).toBeNull();
  });
});

describe('main database guard', () => {
  const env = { SUPABASE_DB_URL: `postgres://postgres.${MAIN_SUPABASE_REF}:x@host/db` };
  it('blocks the live database unless allowed', () => {
    expect(() => assertNotMainDatabase(env, 'Test')).toThrow(/live eOffice/);
    expect(() => assertNotMainDatabase({ ...env, ALLOW_MAIN_DATABASE: 'true' }, 'Test')).not.toThrow();
    expect(() => assertNotMainDatabase({ SUPABASE_DB_URL: 'postgres://other' }, 'Test')).not.toThrow();
  });
});
