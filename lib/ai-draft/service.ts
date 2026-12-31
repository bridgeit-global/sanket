import 'server-only';

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { runStructuredAi } from '@/lib/ai/gateway';
import { getEntriesByIds, type EntrySummary } from '@/lib/correspondence/queries';
import { sql } from '@/lib/db/postgres';
import {
  canonicalDraft,
  draftParagraphs,
  pickDraftFields,
  replaceDraftParagraph,
  replaceDraftParagraphs,
  type DraftFields,
} from './content';
import { findUnsupportedFacts, type VerificationItem } from './fact-check';
import type { ReviseAction, SourceRole } from './options';
import {
  formatDate,
  generatePrompt,
  revisePrompt,
  systemPrompt,
  type DraftLocale,
  type DraftOptions,
} from './prompt';
import { applySources } from './source-lines';

export class DraftError extends Error {
  constructor(
    public readonly code:
      | 'not_found'
      | 'forbidden'
      | 'restricted_source'
      | 'wrong_status'
      | 'own_approval'
      | 'content_changed'
      | 'not_approved'
      | 'bad_paragraph',
  ) {
    super(code);
    this.name = 'DraftError';
  }
}

export type DraftStatus =
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'registered'
  | 'discarded';

export type DraftSource = { entryId: string; role: SourceRole };
export type DraftActor = { id: string; isAdmin: boolean };

type DraftRow = {
  id: string;
  status: DraftStatus;
  locale: DraftLocale;
  subject: string;
  instructions: string;
  options: DraftOptions;
  project_id: string | null;
  current_version: number;
  submitted_by: string | null;
  approved_version: number | null;
  approved_hash: string | null;
  review_note: string | null;
  created_by: string;
  updated_at: Date;
};

type VersionRow = {
  version: number;
  origin: 'ai' | 'staff';
  action: string;
  instruction: string | null;
  fields: DraftFields;
  verification: VerificationItem[];
  created_at: Date;
};

export const hashDraft = (fields: DraftFields): string =>
  createHash('sha256').update(canonicalDraft(fields)).digest('hex');

const strings = { type: 'array', items: { type: 'string' } };
const LETTER_JSON = {
  type: 'object',
  properties: { subject: { type: 'string' }, paragraphs: strings, verification: strings },
  required: ['subject', 'paragraphs', 'verification'],
  additionalProperties: false,
};
const TEXT_JSON = {
  type: 'object',
  properties: { text: { type: 'string' }, verification: strings },
  required: ['text', 'verification'],
  additionalProperties: false,
};
const notes = z.array(z.string().max(1000)).max(30);
const letterSchema = z.object({
  subject: z.string().trim().min(1).max(1000),
  paragraphs: z.array(z.string().max(8000)).min(1).max(30),
  verification: notes,
});
const textSchema = z.object({ text: z.string().trim().min(1).max(8000), verification: notes });

/** Restricted letters stop here, before any prompt is built. */
async function loadSources(sources: DraftSource[]) {
  const entries = await getEntriesByIds(sources.map((source) => source.entryId));
  if (entries.length !== new Set(sources.map((source) => source.entryId)).size) {
    throw new DraftError('not_found');
  }
  if (entries.some((entry) => entry.restricted)) throw new DraftError('restricted_source');
  return entries;
}

const sourceTexts = (entries: EntrySummary[]) =>
  entries.map((e) => `${e.refNo ?? ''}\n${formatDate(e.date)}\n${e.fromTo}\n${e.subject}`);

const verificationFor = (
  fields: DraftFields,
  aiNotes: string[],
  known: string[],
): VerificationItem[] => [
  ...findUnsupportedFacts([fields.subject, ...draftParagraphs(fields)].join('\n'), [
    // The seat number is part of the office's own identity.
    '172',
    ...known,
  ]),
  ...aiNotes.filter((text) => text.trim()).map((text) => ({ kind: 'note' as const, text })),
];

async function addVersion(input: {
  draftId: string;
  expectedVersion: number;
  origin: 'ai' | 'staff';
  action: string;
  instruction: string | null;
  fields: DraftFields;
  verification: VerificationItem[];
  userId: string;
  status: DraftStatus;
  from: DraftStatus[];
}): Promise<number> {
  return (await sql.begin(async (tx) => {
    const [draft] = await tx<{ current_version: number }[]>`
      update "LetterDraft" set
        current_version = current_version + 1, status = ${input.status},
        subject = ${input.fields.subject.slice(0, 1000)},
        submitted_by = ${input.status === 'in_review' ? input.userId : null},
        approved_version = null, approved_hash = null, approved_by = null, approved_at = null,
        updated_at = now()
      where id = ${input.draftId} and current_version = ${input.expectedVersion}
        and status = any(${input.from})
      returning current_version`;
    if (!draft) throw new DraftError('wrong_status');
    await tx`
      insert into "LetterDraftVersion"
        (draft_id, version, origin, action, instruction, fields, content_hash, verification, created_by)
      values (${input.draftId}, ${draft.current_version}, ${input.origin}, ${input.action},
        ${input.instruction}, ${tx.json(input.fields)}, ${hashDraft(input.fields)},
        ${tx.json(input.verification)}, ${input.userId})`;
    await tx`
      insert into "LetterDraftEvent" (draft_id, kind, version, actor_id)
      values (${input.draftId}, ${input.action}, ${draft.current_version}, ${input.userId})`;
    return draft.current_version;
  })) as number;
}

async function getOwnedDraft(id: string, actor: DraftActor): Promise<DraftRow> {
  const [draft] = await sql<DraftRow[]>`select * from "LetterDraft" where id = ${id}`;
  if (!draft) throw new DraftError('not_found');
  if (draft.created_by !== actor.id && !actor.isAdmin) throw new DraftError('forbidden');
  return draft;
}

const getSources = (draftId: string) =>
  sql<{ entry_id: string; role: SourceRole }[]>`
    select entry_id, role from "LetterDraftSource" where draft_id = ${draftId}`;

export async function generateDraft(input: {
  actor: DraftActor;
  locale: DraftLocale;
  instructions: string;
  options: DraftOptions;
  projectId: string | null;
  sources: DraftSource[];
  fields: DraftFields;
}) {
  const entries = await loadSources(input.sources);
  const [{ id }] = await sql<{ id: string }[]>`
    insert into "LetterDraft" (locale, instructions, options, project_id, created_by)
    values (${input.locale}, ${input.instructions}, ${sql.json(input.options)},
      ${input.projectId}, ${input.actor.id})
    returning id`;
  try {
    for (const source of input.sources) {
      await sql`
        insert into "LetterDraftSource" (draft_id, entry_id, role)
        values (${id}, ${source.entryId}, ${source.role}) on conflict do nothing`;
    }
    const reply = await runStructuredAi({
      purpose: 'letter_draft',
      userId: input.actor.id,
      draftId: id,
      system: systemPrompt(input.locale, input.options.draftType),
      prompt: generatePrompt({ ...input, sources: entries }),
      schemaName: 'letter',
      jsonSchema: LETTER_JSON,
      schema: letterSchema,
    });
    const roles = new Map(input.sources.map((s) => [s.entryId, s.role]));
    const fields = applySources(
      replaceDraftParagraphs({ ...input.fields, subject: reply.subject }, reply.paragraphs),
      entries.map((entry) => ({ ...entry, role: roles.get(entry.id) ?? 'background' })),
      input.locale,
    );
    const verification = verificationFor(fields, reply.verification, [
      input.instructions,
      input.options.expectedAction,
      ...sourceTexts(entries),
    ]);
    const version = await addVersion({
      draftId: id,
      expectedVersion: 0,
      origin: 'ai',
      action: 'generate',
      instruction: input.instructions,
      fields,
      verification,
      userId: input.actor.id,
      status: 'draft',
      from: ['draft'],
    });
    return { id, version, status: 'draft' as DraftStatus, fields, verification };
  } catch (error) {
    // Nothing was produced, so do not leave an empty draft behind.
    await sql`delete from "LetterDraft" where id = ${id} and current_version = 0`.catch(() => {});
    throw error;
  }
}

export async function reviseDraft(input: {
  id: string;
  actor: DraftActor;
  action: ReviseAction;
  instruction: string;
  paragraphIndex: number | null;
  fields: DraftFields;
}) {
  const draft = await getOwnedDraft(input.id, input.actor);
  if (draft.status === 'registered' || draft.status === 'discarded') {
    throw new DraftError('wrong_status');
  }
  const paragraphs = draftParagraphs(input.fields);
  const index =
    input.action === 'conclusion'
      ? paragraphs.length - 1
      : input.action === 'paragraph'
        ? input.paragraphIndex
        : null;
  if (index !== null && !paragraphs[index]) throw new DraftError('bad_paragraph');
  if (input.action === 'paragraph' && index === null) throw new DraftError('bad_paragraph');

  const sourceRows = await getSources(draft.id);
  const entries = await loadSources(
    sourceRows.map((row) => ({ entryId: row.entry_id, role: row.role })),
  );
  const history = await sql<{ instruction: string }[]>`
    select instruction from "LetterDraftVersion"
    where draft_id = ${draft.id} and instruction <> '' order by version`;
  const earlierInstructions = history.map((row) => row.instruction);
  const request = {
    purpose: `letter_revise_${input.action}`,
    userId: input.actor.id,
    draftId: draft.id,
    system: systemPrompt(draft.locale, draft.options.draftType),
    prompt: revisePrompt({ ...input, paragraphIndex: index, earlierInstructions, sources: entries }),
  };

  let fields: DraftFields;
  let aiNotes: string[];
  if (input.action === 'subject' || index !== null) {
    const reply = await runStructuredAi({
      ...request,
      schemaName: 'letter_part',
      jsonSchema: TEXT_JSON,
      schema: textSchema,
    });
    aiNotes = reply.verification;
    fields =
      index === null
        ? { ...input.fields, subject: reply.text.replace(/\s+/g, ' ') }
        : replaceDraftParagraph(input.fields, index, reply.text);
  } else {
    const reply = await runStructuredAi({
      ...request,
      schemaName: 'letter',
      jsonSchema: LETTER_JSON,
      schema: letterSchema,
    });
    aiNotes = reply.verification;
    fields = replaceDraftParagraphs(
      { ...input.fields, subject: reply.subject },
      reply.paragraphs,
    );
  }

  const verification = verificationFor(fields, aiNotes, [
    ...earlierInstructions,
    input.instruction,
    ...sourceTexts(entries),
  ]);
  const version = await addVersion({
    draftId: draft.id,
    expectedVersion: draft.current_version,
    origin: 'ai',
    action: input.action,
    instruction: input.instruction || null,
    fields,
    verification,
    userId: input.actor.id,
    status: 'draft',
    from: ['draft', 'in_review', 'changes_requested', 'approved'],
  });
  return { id: draft.id, version, status: 'draft' as DraftStatus, fields, verification };
}

/** Save exactly what staff see now and send that version for approval. */
export async function submitDraft(id: string, actor: DraftActor, fields: DraftFields) {
  const draft = await getOwnedDraft(id, actor);
  const [known, sourceRows] = await Promise.all([
    sql<{ instruction: string }[]>`
      select instruction from "LetterDraftVersion"
      where draft_id = ${id} and instruction <> ''`,
    getSources(id),
  ]);
  const entries = await getEntriesByIds(sourceRows.map((row) => row.entry_id));
  await addVersion({
    draftId: id,
    expectedVersion: draft.current_version,
    origin: 'staff',
    action: 'submit',
    instruction: null,
    fields,
    verification: verificationFor(fields, [], [
      ...known.map((row) => row.instruction),
      ...sourceTexts(entries),
    ]),
    userId: actor.id,
    status: 'in_review',
    from: ['draft', 'changes_requested'],
  });
}

export async function reviewDraft(input: {
  id: string;
  actor: DraftActor;
  version: number;
  decision: 'approve' | 'return';
  note: string;
}): Promise<void> {
  if (!input.actor.isAdmin) throw new DraftError('forbidden');
  await sql.begin(async (tx) => {
    const [draft] = await tx<DraftRow[]>`
      select * from "LetterDraft" where id = ${input.id} for update`;
    if (!draft) throw new DraftError('not_found');
    if (draft.status !== 'in_review' || draft.current_version !== input.version) {
      throw new DraftError('wrong_status');
    }
    if (input.decision === 'approve') {
      // The person who sent the letter cannot also approve it.
      if (draft.submitted_by === input.actor.id || draft.created_by === input.actor.id) {
        throw new DraftError('own_approval');
      }
      await tx`
        update "LetterDraft" d set status = 'approved', approved_version = v.version,
          approved_hash = v.content_hash, approved_by = ${input.actor.id}, approved_at = now(),
          review_note = ${input.note || null}, updated_at = now()
        from "LetterDraftVersion" v
        where d.id = ${input.id} and v.draft_id = d.id and v.version = ${input.version}`;
    } else {
      await tx`
        update "LetterDraft" set status = 'changes_requested',
          review_note = ${input.note || null}, updated_at = now()
        where id = ${input.id}`;
    }
    await tx`
      insert into "LetterDraftEvent" (draft_id, kind, version, note, actor_id)
      values (${input.id}, ${input.decision}, ${input.version}, ${input.note || null},
        ${input.actor.id})`;
  });
}

export async function discardDraft(id: string, actor: DraftActor): Promise<void> {
  await getOwnedDraft(id, actor);
  const rows = await sql`
    update "LetterDraft" set status = 'discarded', updated_at = now()
    where id = ${id} and status <> 'registered' returning id`;
  if (rows.length === 0) throw new DraftError('wrong_status');
  await sql`
    insert into "LetterDraftEvent" (draft_id, kind, actor_id) values (${id}, 'discard', ${actor.id})`;
}

export async function listDrafts(actor: DraftActor) {
  const rows = await sql<
    Array<DraftRow & { author: string | null }>
  >`
    select d.*, u.user_id as author from "LetterDraft" d
    left join "User" u on u.id = d.created_by
    where d.current_version > 0 and (
      (d.created_by = ${actor.id} and d.status not in ('registered', 'discarded'))
      or (${actor.isAdmin} and d.status = 'in_review'))
    order by d.updated_at desc limit 50`;
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    locale: row.locale,
    subject: row.subject,
    version: row.current_version,
    author: row.author,
    mine: row.created_by === actor.id,
    reviewNote: row.review_note,
    updatedAt: row.updated_at,
  }));
}

export async function getDraft(id: string, actor: DraftActor) {
  const draft = await getOwnedDraft(id, actor);
  const versions = await sql<VersionRow[]>`
    select version, origin, action, instruction, fields, verification, created_at
    from "LetterDraftVersion" where draft_id = ${id} order by version desc limit 50`;
  const sourceRows = await getSources(id);
  const entries = await getEntriesByIds(sourceRows.map((row) => row.entry_id));
  const roles = new Map(sourceRows.map((row) => [row.entry_id, row.role]));
  return {
    id: draft.id,
    status: draft.status,
    locale: draft.locale,
    instructions: draft.instructions,
    projectId: draft.project_id,
    version: draft.current_version,
    mine: draft.created_by === actor.id,
    reviewNote: draft.review_note,
    sources: entries.map((entry) => ({ entry, role: roles.get(entry.id) ?? 'background' })),
    versions: versions.map((row) => ({
      version: row.version,
      origin: row.origin,
      action: row.action,
      instruction: row.instruction,
      fields: pickDraftFields(row.fields),
      verification: row.verification,
      createdAt: row.created_at,
    })),
  };
}

/** True when this subject belongs to the user's AI draft that nobody approved. */
export async function hasUnapprovedDraftWithSubject(
  userId: string,
  subject: string,
): Promise<boolean> {
  const rows = await sql`
    select 1 from "LetterDraft" d
    where d.created_by = ${userId}
      and d.status in ('draft', 'in_review', 'changes_requested', 'approved')
      and exists (select 1 from "LetterDraftVersion" v
        where v.draft_id = d.id and btrim(v.fields->>'subject') = ${subject.trim()})
    limit 1`;
  return rows.length > 0;
}

/**
 * Reserve an approved draft for registration. Fails unless the letter is word
 * for word the version a person approved.
 */
export async function claimApprovedDraft(
  id: string,
  actor: DraftActor,
  fields: DraftFields,
): Promise<{ projectId: string | null }> {
  const draft = await getOwnedDraft(id, actor);
  if (draft.status !== 'approved') throw new DraftError('not_approved');
  if (draft.approved_hash !== hashDraft(fields)) throw new DraftError('content_changed');
  const rows = await sql`
    update "LetterDraft" set status = 'registered', updated_at = now()
    where id = ${id} and status = 'approved' and approved_hash = ${draft.approved_hash}
    returning id`;
  if (rows.length === 0) throw new DraftError('not_approved');
  return { projectId: draft.project_id };
}

/** The register entry could not be created, so the approval still stands. */
export async function releaseClaimedDraft(id: string): Promise<void> {
  await sql`
    update "LetterDraft" set status = 'approved', updated_at = now()
    where id = ${id} and status = 'registered' and register_entry_id is null`;
}

/** Keep the letters used by the draft as real links on the outward entry. */
export async function finishDraftRegistration(
  id: string,
  entryId: string,
  userId: string,
): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`
      update "LetterDraft" set register_entry_id = ${entryId}, updated_at = now()
      where id = ${id}`;
    await tx`
      insert into "CorrespondenceLink" (from_entry_id, to_entry_id, kind, created_by)
      select ${entryId}, s.entry_id, k.kind, ${userId}
      from "LetterDraftSource" s
      cross join (values ('refers_to'), ('encloses')) as k(kind)
      where s.draft_id = ${id} and s.entry_id <> ${entryId}
        and ((k.kind = 'refers_to' and s.role in ('reference', 'both'))
          or (k.kind = 'encloses' and s.role in ('enclosure', 'both')))
      on conflict do nothing`;
    await tx`
      insert into "LetterDraftEvent" (draft_id, kind, actor_id)
      values (${id}, 'register', ${userId})`;
  });
}
