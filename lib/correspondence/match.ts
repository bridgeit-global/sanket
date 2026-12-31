import { toWesternDigits } from '@/lib/locale-digits';

export type MatchReason =
  | 'cited_with_date'
  | 'cited'
  | 'same_matter'
  | 'same_project'
  | 'similar_subject'
  | 'same_office';

export type MatchStrength = 'strong' | 'likely' | 'possible';

export type MatchCandidate = {
  refNo: string | null;
  /** YYYY-MM-DD */
  date: string;
  sameMatter: boolean;
  sameProject: boolean;
  subjectSimilarity: number;
  officeSimilarity: number;
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the text cites this exact number, not a longer one containing it. */
export function citesReference(text: string, refNo: string): boolean {
  const ref = toWesternDigits(refNo).trim();
  // A bare short number is far too common to count as a citation.
  if (ref.length < 4 || !/\d/.test(ref) || !/[^\d]/.test(ref)) return false;
  return new RegExp(
    `(?<![\\p{L}\\d/])${escape(ref).replace(/\s+/g, '\\s*')}(?![\\d/])`,
    'iu',
  ).test(toWesternDigits(text));
}

export function citesDate(text: string, isoDate: string): boolean {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  return new RegExp(
    `(?<!\\d)0?${day}\\s*[./-]\\s*0?${month}\\s*[./-]\\s*(?:${year}|${String(year).slice(2)})(?!\\d)`,
  ).test(toWesternDigits(text));
}

/** Proof first, similar wording last. Null when there is no useful evidence. */
export function rateMatch(
  text: string,
  candidate: MatchCandidate,
): { strength: MatchStrength; reasons: MatchReason[]; score: number } | null {
  const reasons: MatchReason[] = [];
  let score = 0;
  if (candidate.refNo && citesReference(text, candidate.refNo)) {
    // Numbers are reused, so a citation is only proof together with its date.
    const dated = citesDate(text, candidate.date);
    reasons.push(dated ? 'cited_with_date' : 'cited');
    score += dated ? 100 : 60;
  }
  if (candidate.sameMatter) {
    reasons.push('same_matter');
    score += 50;
  }
  if (candidate.sameProject) {
    reasons.push('same_project');
    score += 30;
  }
  if (candidate.subjectSimilarity >= 0.3) {
    reasons.push('similar_subject');
    score += Math.round(candidate.subjectSimilarity * 25);
  }
  if (reasons.length === 0) return null;
  if (candidate.officeSimilarity >= 0.5) {
    reasons.push('same_office');
    score += 5;
  }
  const strength: MatchStrength =
    reasons.includes('cited_with_date') || reasons.includes('same_matter')
      ? 'strong'
      : reasons.includes('cited') || reasons.includes('same_project')
        ? 'likely'
        : 'possible';
  return { strength, reasons, score };
}
