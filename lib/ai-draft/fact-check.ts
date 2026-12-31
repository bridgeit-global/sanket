import { toWesternDigits } from '@/lib/locale-digits';

export type VerificationItem = { kind: 'number' | 'source' | 'note'; text: string };

const NUMBER = /\d+(?:[.,/:-]\d+)*/g;

function numbersIn(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [shown] of toWesternDigits(text).matchAll(NUMBER)) {
    const key = shown
      .replace(/(?<=\d),(?=\d)/g, '')
      .split(/[./:-]/)
      .map((part) => part.replace(/^0+(?=\d)/, ''))
      .join('-');
    found.set(key, shown);
  }
  return found;
}

/** Claims that must be named in the source before a letter may rely on them. */
const AUTHORITY_CLAIMS: Array<{ label: string; pattern: RegExp }> = [
  {
    label: 'Government Resolution or circular',
    pattern: /शासन निर्णय|परिपत्रक|government resolution|\bG\.?R\.?\b|circular/iu,
  },
  { label: 'Court order', pattern: /न्यायालय|court|judg(?:e)?ment/iu },
  { label: 'Act or legal section', pattern: /अधिनियम|कलम|\bAct\b|\bsection\s+\d/iu },
];

/**
 * Compare a draft with everything the office supplied. Anything the sources do
 * not contain is listed for a person to verify.
 */
export function findUnsupportedFacts(
  draft: string,
  sources: string[],
): VerificationItem[] {
  const sourceText = sources.join('\n');
  const known = numbersIn(sourceText);
  const items: VerificationItem[] = [];
  for (const [key, shown] of numbersIn(draft)) {
    if (!known.has(key)) items.push({ kind: 'number', text: shown });
  }
  for (const claim of AUTHORITY_CLAIMS) {
    if (claim.pattern.test(draft) && !claim.pattern.test(sourceText)) {
      items.push({ kind: 'source', text: claim.label });
    }
  }
  return items;
}
