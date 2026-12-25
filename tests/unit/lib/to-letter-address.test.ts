import { describe, expect, it } from 'vitest';
import {
  formatAddressMasterRecipient,
  toLetterAddress,
} from '@/lib/letters/format-address-master';

const base = {
  name: 'Axis Bank Foundation',
  nameMr: 'ॲक्सिस बँक फाउंडेशन',
  addressType: 'school',
  positionTitleEn: 'Officer-in-Charge',
  positionTitleMr: 'कार्यालय प्रमुख',
  line1En: 'Axis Bank Foundation',
  line1Mr: 'ॲक्सिस बँक फाउंडेशन',
  line2En: 'Axis House',
  line2Mr: 'ॲक्सिस हाऊस',
  line3En: 'Worli',
  line3Mr: 'वरळी',
  cityEn: 'Mumbai',
  cityMr: 'मुंबई',
  stateEn: 'Maharashtra',
  stateMr: 'महाराष्ट्र',
  pincode: '400025',
};

const ration = {
  ...base,
  addressType: 'ration_office',
  name: 'Mumbai',
  nameMr: 'मुंबई',
  positionTitleEn: 'Controller of Rationing',
  positionTitleMr: 'शिधावाटप नियंत्रक',
  line1En: 'Office of the Controller',
  line1Mr: 'नियंत्रक कार्यालय',
};

describe('toLetterAddress', () => {
  it('prints an organisation name once when line 1 repeats it', () => {
    const row = toLetterAddress(base);
    expect(formatAddressMasterRecipient(row, 'en', { multiline: true })).toBe(
      '<span class="var">Axis Bank Foundation</span>,<br>Axis House,<br>Worli, Mumbai - 400025',
    );
    expect(formatAddressMasterRecipient(row, 'mr', { multiline: true })).toBe(
      '<span class="var">ॲक्सिस बँक फाउंडेशन</span>,<br>ॲक्सिस हाऊस,<br>वरळी, मुंबई - ४०००२५',
    );
  });

  it('handles each language on its own and keeps the only address line', () => {
    const mrDiffers = toLetterAddress({ ...base, line1Mr: 'मुख्य कार्यालय' });
    expect(mrDiffers.line1En).toBe('Axis House');
    expect(mrDiffers.line1Mr).toBe('मुख्य कार्यालय');
    expect(toLetterAddress({ ...base, line2En: '', line3En: '' }).line1En).toBe(
      'Axis Bank Foundation',
    );
  });

  it('names the officer when a ration office entry holds only a place', () => {
    const row = toLetterAddress(ration);
    expect(row.name).toBe('Controller of Rationing, Mumbai');
    expect(row.nameMr).toBe('शिधावाटप नियंत्रक, मुंबई');
    expect(formatAddressMasterRecipient(row, 'en', { multiline: true })).toContain(
      '<span class="var">Controller of Rationing, Mumbai</span>',
    );
  });

  it('uses the office in line 1 as the name of a numbered ration office', () => {
    const row = toLetterAddress({
      ...ration,
      name: '1-A Azad Maidan',
      nameMr: '१-ए आझाद मैदान',
      positionTitleEn: 'Rationing Officer',
      positionTitleMr: 'शिधावाटप अधिकारी',
      line1En: 'Rationing Office 1-A – Azad Maidan',
      line1Mr: 'शिधावाटप कार्यालय १-ए – आझाद मैदान',
    });
    expect(formatAddressMasterRecipient(row, 'mr', { multiline: true })).toBe(
      '<span class="var">शिधावाटप कार्यालय १-ए – आझाद मैदान</span>,<br>ॲक्सिस हाऊस,<br>वरळी, मुंबई - ४०००२५',
    );
    expect(row.name).toBe('Rationing Office 1-A – Azad Maidan');
    expect(row.line1En).toBe('Axis House');
  });

  it('leaves ration offices named after the office, and other types, unchanged', () => {
    const office = 'Rationing Office 49-E, Anushakti Nagar';
    const row = { ...ration, name: office, positionTitleEn: office };
    expect(toLetterAddress(row)).toEqual(row);
    const bmc = { ...ration, addressType: 'office' };
    expect(toLetterAddress(bmc)).toEqual(bmc);
  });
});
