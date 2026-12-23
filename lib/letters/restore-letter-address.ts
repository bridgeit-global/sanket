import {
  EMPTY_ADDRESS_PARTS,
  type AddressMasterAddressParts,
} from '@/lib/letters/format-address-master';
import {
  DEFAULT_CITY,
  DEFAULT_STATE,
  localizedCityParts,
  localizedStateParts,
} from '@/lib/letters/indian-locations';
import type { LetterLocale } from '@/lib/letters/templates';
import { toWesternDigits } from '@/lib/locale-digits';

export type RestoredLetterAddress = {
  /** Bold recipient name that prefixes the address, when the text has one. */
  name: string;
  parts: AddressMasterAddressParts;
};

const RECIPIENT_NAME = /^\s*<span class="var">([\s\S]*?)<\/span>\s*,?\s*(?:<br\s*\/?>)?/i;
const TRAILING_PINCODE = /(?:\s*-\s*|\s+|^)([\d०-९]{6})\s*$/;

function decodeText(value: string): string {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * Split an address saved on a letter back into form fields.
 *
 * Letters store only the formatted text ("line1, line2, city - pincode", or the
 * same with line breaks). The state is never printed, so the last segment is the city.
 *
 * State and city are always filled: the address form writes its defaults back
 * into the letter when either is missing, which would alter an address that was
 * only opened.
 */
export function restoreLetterAddress(
  text: string,
  locale: LetterLocale,
): RestoredLetterAddress {
  const nameMatch = text.match(RECIPIENT_NAME);
  const name = nameMatch ? decodeText(nameMatch[1]) : '';
  const addressText = nameMatch ? text.slice(nameMatch[0].length) : text;

  let segments = addressText
    .split(/<br\s*\/?>|\r?\n|,/i)
    .map(decodeText)
    .filter(Boolean);

  let pincode = '';
  const last = segments[segments.length - 1];
  const pincodeMatch = last?.match(TRAILING_PINCODE);
  if (last && pincodeMatch) {
    pincode = toWesternDigits(pincodeMatch[1]);
    segments = [
      ...segments.slice(0, -1),
      last.slice(0, pincodeMatch.index).trim(),
    ].filter(Boolean);
  }

  const city = segments.length > 1 ? (segments.pop() ?? '') : '';
  const [line1 = '', line2 = '', ...rest] = segments;
  const line3 = rest.join(', ');

  const localized: Partial<AddressMasterAddressParts> =
    locale === 'mr'
      ? { line1Mr: line1, line2Mr: line2, line3Mr: line3, cityMr: city }
      : { line1En: line1, line2En: line2, line3En: line3, cityEn: city };

  return {
    name,
    parts: {
      ...EMPTY_ADDRESS_PARTS,
      ...localizedStateParts(DEFAULT_STATE),
      ...localized,
      ...(city ? {} : localizedCityParts(DEFAULT_CITY)),
      pincode,
    },
  };
}
