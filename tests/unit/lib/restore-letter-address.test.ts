import { describe, expect, it } from 'vitest';
import {
  EMPTY_ADDRESS_PARTS,
  formatAddressMaster,
  formatAddressMasterMultiline,
} from '@/lib/letters/format-address-master';
import { restoreLetterAddress } from '@/lib/letters/restore-letter-address';

const STATE = { stateEn: 'Maharashtra', stateMr: 'महाराष्ट्र' };

const marathi = {
  ...EMPTY_ADDRESS_PARTS,
  ...STATE,
  line1Mr: 'तहसीलदार कार्यालय',
  line2Mr: 'टोपीवाला कॉलेज इमारत',
  line3Mr: 'मुलुंड पश्चिम',
  cityMr: 'मुंबई',
  pincode: '400080',
};

describe('restoreLetterAddress', () => {
  it('round-trips a Marathi address in both printed layouts', () => {
    for (const text of [
      formatAddressMaster(marathi, 'mr'),
      formatAddressMasterMultiline(marathi, 'mr'),
    ]) {
      expect(restoreLetterAddress(text, 'mr')).toEqual({ name: '', parts: marathi });
    }
  });

  it('round-trips an English address without a third line', () => {
    const parts = {
      ...EMPTY_ADDRESS_PARTS,
      ...STATE,
      line1En: 'M East Ward Office',
      line2En: 'Deonar',
      cityEn: 'Mumbai',
      pincode: '400043',
    };
    const text = formatAddressMasterMultiline(parts, 'en');
    expect(restoreLetterAddress(text, 'en').parts).toEqual(parts);
  });

  it('separates the bold recipient name and unescapes it', () => {
    const restored = restoreLetterAddress(
      `<span class="var">Water &amp; Sewerage Officer</span>,<br>${formatAddressMasterMultiline(marathi, 'mr')}`,
      'mr',
    );
    expect(restored).toEqual({ name: 'Water & Sewerage Officer', parts: marathi });
  });

  it('keeps every segment of a long address', () => {
    const { parts } = restoreLetterAddress('A, B, C, D, Mumbai - 400088', 'en');
    expect(parts).toMatchObject({
      line1En: 'A',
      line2En: 'B',
      line3En: 'C, D',
      cityEn: 'Mumbai',
      pincode: '400088',
    });
  });

  it('always fills state and city, so the address form has no defaults to write back', () => {
    for (const text of ['', 'देवनार']) {
      const { parts } = restoreLetterAddress(text, 'mr');
      expect(parts).toMatchObject({ ...STATE, cityEn: 'Mumbai', cityMr: 'मुंबई' });
      expect(parts.line1Mr).toBe(text);
    }
  });
});
