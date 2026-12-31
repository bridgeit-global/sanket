import { z } from 'zod';
import {
  DRAFT_LENGTHS,
  DRAFT_TONES,
  DRAFT_TYPES,
  REVISE_ACTIONS,
  SOURCE_ROLES,
} from './options';

const keys = <T extends Record<string, unknown>>(options: T) =>
  z.enum(Object.keys(options) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]]);

const fields = z.record(z.string(), z.unknown());

export const generateRequest = z.object({
  locale: z.enum(['mr', 'en']),
  instructions: z.string().trim().min(5).max(8000),
  options: z.object({
    draftType: keys(DRAFT_TYPES),
    tone: keys(DRAFT_TONES),
    length: keys(DRAFT_LENGTHS),
    expectedAction: z.string().trim().max(500),
  }),
  projectId: z.string().uuid().nullable(),
  sources: z
    .array(
      z.object({
        entryId: z.string().uuid(),
        role: z.enum(SOURCE_ROLES as ['reference', 'enclosure', 'both', 'background']),
      }),
    )
    .max(15),
  fields,
});

export const draftActionRequest = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('revise'),
    revise: keys(REVISE_ACTIONS),
    instruction: z.string().trim().max(4000),
    paragraphIndex: z.number().int().min(0).nullable(),
    fields,
  }),
  z.object({ action: z.literal('submit'), fields }),
  z.object({
    action: z.enum(['approve', 'return']),
    version: z.number().int(),
    note: z.string().trim().max(2000),
  }),
  z.object({ action: z.literal('discard') }),
]);
