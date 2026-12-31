/**
 * Replace private numbers with placeholders before text leaves eOffice, and put
 * them back in the reply. Matches Western and Devanagari digits.
 */
const D = '[0-9०-९]';
const NOT_DIGIT_BEFORE = `(?<!${D})`;
const NOT_DIGIT_AFTER = `(?!${D})`;

const PATTERNS: RegExp[] = [
  // Bank account number, only when the text says it is one.
  new RegExp(
    `(?<=(?:account|a/c|खाते|खाता)[^0-9०-९\\n]{0,25})${D}{9,18}${NOT_DIGIT_AFTER}`,
    'giu',
  ),
  // Aadhaar
  new RegExp(`${NOT_DIGIT_BEFORE}${D}{4}[ -]?${D}{4}[ -]?${D}{4}${NOT_DIGIT_AFTER}`, 'gu'),
  // Indian mobile
  new RegExp(`(?:\\+91[ -]?)?${NOT_DIGIT_BEFORE}[6-9६-९]${D}{4}[ -]?${D}{5}${NOT_DIGIT_AFTER}`, 'gu'),
  // PAN, IFSC, voter ID
  /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g,
  /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
  /\b[A-Z]{3}[0-9]{7}\b/g,
];

export class PrivateNumberMask {
  private readonly values: string[] = [];

  mask(text: string): string {
    let masked = text;
    for (const pattern of PATTERNS) {
      masked = masked.replace(pattern, (value) => {
        let index = this.values.indexOf(value);
        if (index === -1) index = this.values.push(value) - 1;
        return `[[PRIVATE_${String.fromCharCode(65 + (index % 26))}${'X'.repeat(Math.floor(index / 26))}]]`;
      });
    }
    return masked;
  }

  unmask(text: string): string {
    return this.values.reduce(
      (result, value, index) =>
        result
          .split(
            `[[PRIVATE_${String.fromCharCode(65 + (index % 26))}${'X'.repeat(Math.floor(index / 26))}]]`,
          )
          .join(value),
      text,
    );
  }
}
