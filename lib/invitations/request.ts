import { z } from 'zod';
import {
  ATTENDANCE,
  DISPATCH_MODES,
  LANGUAGES,
  OCCASIONS,
  RSVP_CHANNELS,
  RSVP_KINDS,
  type Occasion,
} from './options';

const text = (max: number) => z.string().trim().max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal(''));
const date = z.string().date().nullable();
const uuid = z.string().uuid();

export const aiImages = z
  .array(
    z.object({
      contentType: z.enum(['image/jpeg', 'image/png']),
      base64: z.string().max(2_500_000).regex(/^[A-Za-z0-9+/]+=*$/),
    }),
  )
  .max(8);

export const occasionKeys = Object.keys(OCCASIONS) as [Occasion, ...Occasion[]];

export const invitationDetails = z.object({
  language: z.enum(LANGUAGES),
  organiser: text(300),
  contactPerson: text(200),
  contactPhone: text(60),
  contactEmail: z.string().trim().email().max(200).or(z.literal('')),
  rsvpBy: date,
  remarks: text(2000),
  programmes: z
    .array(
      z.object({
        id: uuid.nullable(),
        title: text(255).min(1),
        occasion: z.enum(occasionKeys),
        date,
        startTime: time,
        endTime: time,
        venue: text(300),
        address: text(500),
        mapUrl: z
          .string()
          .trim()
          .max(500)
          .regex(/^https?:\/\//i)
          .or(z.literal('')),
        invitedAs: text(100),
        person: z.enum(['SANA', 'NAWAB']),
        recipients: z
          .array(z.object({ name: text(200).min(1), designation: text(200), address: text(500) }))
          .max(6),
      }),
    )
    .min(1)
    .max(8),
});
export type InvitationDetails = z.infer<typeof invitationDetails>;

export const invitationAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read'), images: aiImages }),
  z.object({
    action: z.literal('verify'),
    details: invitationDetails,
    notDuplicate: z.boolean(),
  }),
  z.object({ action: z.literal('mark_duplicate'), of: uuid.nullable() }),
  z.object({ action: z.literal('cancel') }),
  z.object({
    action: z.literal('decide'),
    programmeId: uuid,
    attendance: z.enum(ATTENDANCE),
    arrivalTime: time,
    representative: text(200),
    dailyProgrammeId: uuid.nullable(),
  }),
  z.object({
    action: z.literal('rsvp_create'),
    programmeId: uuid,
    kind: z.enum(RSVP_KINDS),
    locale: z.enum(['mr', 'hi', 'en']),
  }),
  z.object({ action: z.literal('rsvp_approve'), messageId: uuid, body: text(3000).min(1) }),
  z.object({
    action: z.literal('rsvp_sent'),
    messageId: uuid,
    channel: z.enum(RSVP_CHANNELS),
    failed: z.boolean(),
  }),
  z.object({ action: z.literal('rsvp_cancel'), messageId: uuid }),
  z.object({ action: z.literal('rsvp_reply'), messageId: uuid, reply: text(2000).min(1) }),
  z.object({
    action: z.literal('letters_prepare'),
    programmeId: uuid,
    recipientIndex: z.number().int().min(0).max(5),
  }),
  z.object({ action: z.literal('letter_submit'), letterId: uuid }),
  z.object({ action: z.literal('letters_skip'), programmeId: uuid, reason: text(300) }),
  z.object({
    action: z.literal('dispatch'),
    letterId: uuid,
    mode: z.enum(DISPATCH_MODES),
    status: z.enum(['sent', 'delivered', 'failed']),
    note: text(500),
  }),
]);
export type InvitationAction = z.infer<typeof invitationAction>;
