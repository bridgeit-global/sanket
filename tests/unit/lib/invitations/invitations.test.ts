import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import mr from '@/messages/mr.json';
import { greetingInstructions, greetingLetterFields } from '@/lib/invitations/letter-fields';
import { allowedRsvpKinds, messagePhone, OCCASIONS, RSVP_KINDS } from '@/lib/invitations/options';
import { cleanReading, type Reading } from '@/lib/invitations/reading';
import { buildRsvpText, formatRsvpTime } from '@/lib/invitations/rsvp-text';

const facts = {
  title: 'शुभविवाह',
  date: '2027-02-14',
  arrivalTime: '19:30',
  representative: 'श्री. पाटील',
  contactName: 'श्री. जाधव',
  person: 'SANA' as const,
  condolence: false,
};

describe('RSVP wording', () => {
  it('offers only messages that match the decision', () => {
    expect(allowedRsvpKinds({ attendance: 'pending', sentKinds: [] })).toEqual([
      'acknowledgement',
      'details_request',
    ]);
    expect(allowedRsvpKinds({ attendance: 'regret', sentKinds: [] })).toContain('regret');
    expect(allowedRsvpKinds({ attendance: 'regret', sentKinds: [] })).not.toContain('acceptance');
    const changed = allowedRsvpKinds({ attendance: 'regret', sentKinds: ['acceptance'] });
    expect(changed).toContain('cancellation');
    expect(changed).not.toContain('regret');
    expect(allowedRsvpKinds({ attendance: 'accepted', sentKinds: ['acceptance'] })).toContain(
      'revised_time',
    );
  });

  it('writes the arrival time in the language of the message', () => {
    expect(formatRsvpTime('19:30', 'mr')).toBe('सायंकाळी ७:३० वाजता');
    expect(formatRsvpTime('00:05', 'en')).toBe('12:05 am');
    expect(buildRsvpText('acceptance', 'mr', facts)).toContain('१४/०२/२०२७');
    expect(buildRsvpText('acceptance', 'hi', { ...facts, person: 'NAWAB' })).toContain('रहेंगे');
  });

  it('never sends good wishes for a death', () => {
    for (const locale of ['mr', 'hi', 'en'] as const) {
      expect(buildRsvpText('regret', locale, facts)).toMatch(/शुभेच्छा|शुभकामनाएँ|best wishes/);
      expect(buildRsvpText('regret', locale, { ...facts, condolence: true })).not.toMatch(
        /शुभेच्छा|शुभकामनाएँ|best wishes/,
      );
    }
  });

  it('leaves no gap in any message', () => {
    for (const locale of ['mr', 'hi', 'en'] as const) {
      for (const kind of RSVP_KINDS) {
        expect(buildRsvpText(kind, locale, facts)).not.toMatch(/undefined|null|NaN/);
      }
    }
  });
});

describe('reading a card', () => {
  const programme: Reading['programmes'][number] = {
    title: 'उद्घाटन',
    occasion: 'inauguration',
    date: '२०२७-०२-१४',
    year_printed: false,
    start_time: '११:००',
    end_time: 'evening',
    venue: 'चेंबूर',
    address: '',
    map_url: 'javascript:alert(1)',
    invited_as: 'प्रमुख पाहुण्या',
    recipients: [{ name: 'श्री. जाधव', designation: '' }],
  };
  const reading: Reading = {
    is_invitation: true,
    language: 'mr',
    organiser: 'मंडळ',
    contact_person: '',
    contact_phone: '९८२०० १२३४५',
    contact_email: 'not an email',
    rsvp_by: '2027-02-31',
    remarks: '',
    programmes: [programme],
    uncertain: [],
  };

  it('keeps usable values and drops the rest', () => {
    const { details, uncertain } = cleanReading(reading, '2027-01-01');
    expect(details.programmes[0]).toMatchObject({
      date: '2027-02-14',
      startTime: '11:00',
      endTime: '',
      mapUrl: '',
    });
    expect(details.contactPhone).toBe('98200 12345');
    expect(details.contactEmail).toBe('');
    expect(details.rsvpBy).toBeNull();
    expect(uncertain).toEqual(['Year of programme 1 is not printed']);
  });

  it('asks staff to check what is missing', () => {
    const { uncertain } = cleanReading(
      { ...reading, programmes: [{ ...programme, date: '', start_time: '', venue: '', recipients: [] }] },
      '2027-01-01',
    );
    expect(uncertain).toHaveLength(4);
  });
});

describe('greeting letters', () => {
  const recipient = { name: 'A <b>', designation: 'अध्यक्ष', address: 'चेंबूर' };

  it('escapes names and never passes on the attendance decision', () => {
    expect(greetingLetterFields(recipient, 'mr').to).toBe(
      '<span class="var">A &lt;b&gt;</span>,<br>अध्यक्ष<br>चेंबूर',
    );
    const programme = {
      occasion: 'wedding' as const,
      title: 'विवाह',
      date: '2027-02-14',
      venue: 'चेंबूर',
      organiser: '',
      recipient,
      attendance: 'regret',
      representative: 'श्री. पाटील',
    };
    expect(greetingInstructions(programme)).not.toMatch(/regret|पाटील/);
  });
});

it('builds message links only for real mobile numbers', () => {
  expect(messagePhone('+91 98200 12345')).toBe('919820012345');
  expect(messagePhone('098200 12345 / 022 2522 1234')).toBe('919820012345');
  expect(messagePhone('022 2522 1234')).toBeNull();
});

it('has every label in both languages', () => {
  const keys = (value: object, prefix = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object' ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
    );
  expect(keys(mr.invitations)).toEqual(keys(en.invitations));
  expect(Object.keys(en.invitations.occasion)).toEqual(Object.keys(OCCASIONS));
  expect(Object.keys(en.invitations.rsvp.kinds)).toEqual([...RSVP_KINDS]);
});
