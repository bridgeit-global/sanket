/** Occasions, and the letter each one calls for. */
export const OCCASIONS = {
  wedding: 'Wedding, nikah or reception: wedding congratulations',
  birthday: 'Birthday: birthday greetings',
  anniversary: 'Wedding anniversary: anniversary wishes',
  inauguration: 'Inauguration or opening: congratulations and best wishes',
  religious: 'Religious programme or festival: greetings and best wishes',
  education: 'School or college programme: appreciation and encouragement',
  sports: 'Sports event: best wishes',
  cultural: 'Cultural programme: appreciation',
  felicitation: 'Felicitation: congratulations',
  award: 'Award ceremony: congratulations',
  foundation_day: 'Foundation day: anniversary greetings to the institution',
  social: 'Social initiative: appreciation',
  condolence: 'Death or condolence meeting: condolence letter',
  other: 'Another occasion: a letter that fits it',
} as const;
export type Occasion = keyof typeof OCCASIONS;

export const LANGUAGES = ['mr', 'hi', 'en', 'ur'] as const;
export type InvitationLanguage = (typeof LANGUAGES)[number];
export type RsvpLocale = 'mr' | 'hi' | 'en';

export const ATTENDANCE = [
  'pending',
  'accepted',
  'tentative',
  'regret',
  'representative',
] as const;
export type Attendance = (typeof ATTENDANCE)[number];

export const RSVP_KINDS = [
  'acknowledgement',
  'acceptance',
  'tentative',
  'regret',
  'representative',
  'revised_time',
  'cancellation',
  'details_request',
] as const;
export type RsvpKind = (typeof RSVP_KINDS)[number];

/** These say nothing about attendance, so staff may send them on their own. */
export const needsApproval = (kind: RsvpKind) =>
  kind !== 'acknowledgement' && kind !== 'details_request';

/**
 * Messages that match the recorded decision. An organiser can never be told
 * something the MLA has not decided.
 */
export function allowedRsvpKinds(input: {
  attendance: Attendance;
  sentKinds: RsvpKind[];
}): RsvpKind[] {
  const { attendance, sentKinds } = input;
  const kinds: RsvpKind[] = [];
  if (!sentKinds.includes('acknowledgement')) kinds.push('acknowledgement');
  const promised = sentKinds.includes('acceptance');
  if (attendance === 'accepted') {
    kinds.push(promised ? 'revised_time' : 'acceptance');
  } else if (attendance === 'regret' && promised) {
    if (!sentKinds.includes('cancellation')) kinds.push('cancellation');
  } else if (attendance !== 'pending' && !sentKinds.includes(attendance)) {
    kinds.push(attendance);
  }
  kinds.push('details_request');
  return kinds;
}

export const RSVP_CHANNELS = ['whatsapp', 'sms', 'email', 'phone', 'in_person'] as const;
export type RsvpChannel = (typeof RSVP_CHANNELS)[number];
export const DISPATCH_MODES = [
  'whatsapp',
  'email',
  'post',
  'hand',
  'representative',
  'in_person',
] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export type Recipient = { name: string; designation: string; address: string };

/** First real Indian mobile in the text, with its country code, or null. */
export function messagePhone(phone: string): string | null {
  for (const part of phone.split(/[\/,;\n]/)) {
    const digits = part.replace(/\D/g, '').replace(/^(?:0+|91(?=\d{10}$))/, '');
    if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  }
  return null;
}
