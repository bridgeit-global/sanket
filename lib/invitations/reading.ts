import { toWesternDigits } from '@/lib/locale-digits';
import type { InvitationLanguage, Occasion } from './options';
import type { InvitationDetails } from './request';

/** What the reader returned, before eOffice checks it. */
export type Reading = {
  is_invitation: boolean;
  language: InvitationLanguage;
  organiser: string;
  contact_person: string;
  contact_phone: string;
  contact_email: string;
  rsvp_by: string;
  remarks: string;
  programmes: Array<{
    title: string;
    occasion: Occasion;
    date: string;
    year_printed: boolean;
    start_time: string;
    end_time: string;
    venue: string;
    address: string;
    map_url: string;
    invited_as: string;
    recipients: Array<{ name: string; designation: string }>;
  }>;
  uncertain: string[];
};

const cut = (value: string, max: number) => value.replace(/[ \t]+/g, ' ').trim().slice(0, max);

function realDate(value: string): string | null {
  const text = toWesternDigits(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text) ? text : null;
}

function realTime(value: string): string {
  const text = toWesternDigits(value).trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : '';
}

/**
 * Keep only usable values and list everything a person must check. The reader's
 * own doubts are added to what the code can see is missing.
 */
export function cleanReading(
  reading: Reading,
  receivedOn: string,
): { details: InvitationDetails; uncertain: string[] } {
  const uncertain = new Set(reading.uncertain.map((item) => cut(item, 200)).filter(Boolean));
  if (!reading.is_invitation) uncertain.add('This does not look like an invitation');

  const programmes = reading.programmes.slice(0, 8).map((item, index) => {
    const n = index + 1;
    const date = realDate(item.date);
    const startTime = realTime(item.start_time);
    if (!date) uncertain.add(`Date of programme ${n} is missing`);
    else if (!item.year_printed) uncertain.add(`Year of programme ${n} is not printed`);
    if (date && date < receivedOn) uncertain.add(`Date of programme ${n} is in the past`);
    if (!startTime) uncertain.add(`Start time of programme ${n} is missing`);
    if (!item.venue.trim() && !item.address.trim()) {
      uncertain.add(`Venue of programme ${n} is missing`);
    }
    return {
      id: null,
      title: cut(item.title, 255) || `Programme ${n}`,
      occasion: item.occasion,
      date,
      startTime,
      endTime: realTime(item.end_time),
      venue: cut(item.venue, 300),
      address: cut(item.address, 500),
      mapUrl: /^https?:\/\/\S+$/i.test(item.map_url.trim()) ? cut(item.map_url, 500) : '',
      invitedAs: cut(item.invited_as, 100),
      person: 'SANA' as const,
      recipients: item.recipients
        .filter((recipient) => recipient.name.trim())
        .slice(0, 6)
        .map((recipient) => ({
          name: cut(recipient.name, 200),
          designation: cut(recipient.designation, 200),
          address: '',
        })),
    };
  });
  programmes.forEach((programme, index) => {
    if (programme.recipients.length === 0) {
      uncertain.add(`Recipient of the letter for programme ${index + 1} is missing`);
    }
  });

  const email = cut(reading.contact_email, 200);
  return {
    details: {
      language: reading.language,
      organiser: cut(reading.organiser, 300),
      contactPerson: cut(reading.contact_person, 200),
      contactPhone: cut(toWesternDigits(reading.contact_phone), 60),
      contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '',
      rsvpBy: realDate(reading.rsvp_by),
      remarks: cut(reading.remarks, 2000),
      programmes,
    },
    uncertain: [...uncertain],
  };
}
