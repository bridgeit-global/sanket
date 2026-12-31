import 'server-only';

import { createHash, randomUUID } from 'node:crypto';
import {
  DraftError,
  generateDraft,
  getDraft,
  reviewDraft,
  submitDraft,
  type DraftStatus,
} from '@/lib/ai-draft/service';
import { draftParagraphs, pickDraftFields, type DraftFields } from '@/lib/ai-draft/content';
import type { AiImage } from '@/lib/ai/gateway';
import { sql } from '@/lib/db/postgres';
import { sanitizeStorageObjectKey } from '@/lib/storage/object-key';
import { supabase } from '@/lib/supabase/server';
import { InvitationError, type InvitationActor } from './access';
import { greetingInstructions, greetingLetterFields } from './letter-fields';
import {
  allowedRsvpKinds,
  needsApproval,
  type Attendance,
  type InvitationLanguage,
  type Occasion,
  type Recipient,
  type RsvpChannel,
  type RsvpKind,
  type RsvpLocale,
} from './options';
import { readInvitationCard } from './read';
import type { InvitationAction, InvitationDetails } from './request';
import { buildRsvpText } from './rsvp-text';

const BUCKET = 'invitations';
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

type InvitationRow = {
  id: string;
  source: 'card' | 'text' | 'phone' | 'inward';
  status: 'to_verify' | 'verified' | 'duplicate' | 'cancelled';
  register_entry_id: string | null;
  duplicate_of: string | null;
  received_on: string;
  original_text: string;
  language: InvitationLanguage;
  organiser: string;
  contact_person: string;
  contact_phone: string;
  contact_email: string;
  rsvp_by: string | null;
  remarks: string;
  uncertain: string[];
};

type ProgrammeRow = {
  id: string;
  invitation_id: string;
  title: string;
  occasion: Occasion;
  date: string | null;
  start_time: string;
  end_time: string;
  venue: string;
  address: string;
  map_url: string;
  invited_as: string;
  recipients: Recipient[];
  person: 'SANA' | 'NAWAB';
  attendance: Attendance;
  arrival_time: string;
  representative: string;
  daily_programme_id: string | null;
  created_programme: boolean;
  letter_skip_reason: string | null;
};

type MessageRow = {
  id: string;
  programme_id: string;
  kind: RsvpKind;
  locale: RsvpLocale;
  body: string;
  status: 'draft' | 'approved' | 'sent' | 'failed' | 'cancelled';
  channel: RsvpChannel | null;
  sent_at: Date | null;
  reply: string;
};

const invitationColumns = () => sql`
  i.id, i.source, i.status, i.register_entry_id, i.duplicate_of, i.received_on::text as received_on,
  i.original_text, i.language, i.organiser, i.contact_person, i.contact_phone, i.contact_email,
  i.rsvp_by::text as rsvp_by, i.remarks, i.uncertain`;
const programmeColumns = () => sql`
  p.id, p.invitation_id, p.title, p.occasion, p.date::text as date, p.start_time, p.end_time,
  p.venue, p.address, p.map_url, p.invited_as, p.recipients, p.person, p.attendance,
  p.arrival_time, p.representative, p.daily_programme_id, p.created_programme,
  p.letter_skip_reason`;

/** Invitations on a restricted Inward letter are only for people with the register. */
async function isRestricted(invitationId: string): Promise<boolean> {
  const [row] = await sql`
    select 1 from "Invitation" i join "RegisterEntry" e on e.id = i.register_entry_id
    where i.id = ${invitationId} and e.restricted`;
  return Boolean(row);
}

async function loadInvitation(id: string): Promise<InvitationRow> {
  const [row] = await sql<InvitationRow[]>`
    select ${invitationColumns()} from "Invitation" i where i.id = ${id}`;
  if (!row) throw new InvitationError('not_found');
  return row;
}

/** A programme of this invitation, which staff have already checked. */
async function loadVerifiedProgramme(invitationId: string, programmeId: string) {
  const invitation = await loadInvitation(invitationId);
  if (invitation.status !== 'verified') throw new InvitationError('not_verified');
  const [programme] = await sql<ProgrammeRow[]>`
    select ${programmeColumns()} from "InvitationProgramme" p
    where p.id = ${programmeId} and p.invitation_id = ${invitationId}`;
  if (!programme) throw new InvitationError('not_found');
  return { invitation, programme };
}

export async function audit(
  recordType: string,
  recordId: string,
  action: string,
  actorId: string,
  detail: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  await sql`
    insert into "AuditEvent" (record_type, record_id, action, detail, actor_id)
    values (${recordType}, ${recordId}, ${action}, ${sql.json(detail)}, ${actorId})`;
}

// Receiving ----------------------------------------------------------------

export type NewFile = { name: string; contentType: string; body: Buffer };

export async function createInvitation(input: {
  actor: InvitationActor;
  source: InvitationRow['source'];
  text: string;
  files: NewFile[];
  registerEntryId: string | null;
}): Promise<{ id: string; existing: boolean }> {
  if (input.registerEntryId) {
    const [entry] = await sql<{ type: string; date: string }[]>`
      select type, date::text as date from "RegisterEntry" where id = ${input.registerEntryId}`;
    if (!entry || entry.type !== 'inward') throw new InvitationError('not_found');
    const [created] = await sql<{ id: string }[]>`
      insert into "Invitation" (source, register_entry_id, received_on, created_by)
      values ('inward', ${input.registerEntryId}, ${entry.date}, ${input.actor.id})
      on conflict (register_entry_id) where register_entry_id is not null do nothing
      returning id`;
    if (created) {
      await audit('invitation', created.id, 'received', input.actor.id, { source: 'inward' });
      return { id: created.id, existing: false };
    }
    const [existing] = await sql<{ id: string }[]>`
      select id from "Invitation" where register_entry_id = ${input.registerEntryId}`;
    return { id: existing.id, existing: true };
  }

  const files = input.files.map((file) => ({
    ...file,
    sha256: createHash('sha256').update(file.body).digest('hex'),
  }));
  // The very same file again opens the record that already exists.
  if (files.length > 0) {
    const [same] = await sql<{ id: string }[]>`
      select i.id from "InvitationFile" f join "Invitation" i on i.id = f.invitation_id
      where f.sha256 = ${files[0].sha256} and i.status in ('to_verify', 'verified')
      order by i.created_at limit 1`;
    if (same) return { id: same.id, existing: true };
  }

  const id = randomUUID();
  const stored: string[] = [];
  try {
    for (const file of files) {
      const path = sanitizeStorageObjectKey(`${id}/${randomUUID()}-${file.name}`);
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file.body, { contentType: file.contentType });
      if (error) throw new Error(`Storage upload failed: ${error.message}`);
      stored.push(path);
    }
    await sql.begin(async (tx) => {
      await tx`
        insert into "Invitation" (id, source, original_text, created_by)
        values (${id}, ${input.source}, ${input.text}, ${input.actor.id})`;
      for (const [index, file] of files.entries()) {
        await tx`
          insert into "InvitationFile"
            (invitation_id, file_name, storage_path, content_type, size_bytes, sha256)
          values (${id}, ${file.name.slice(0, 255)}, ${stored[index]}, ${file.contentType},
            ${file.body.length}, ${file.sha256})`;
      }
    });
  } catch (error) {
    if (stored.length > 0) await supabase.storage.from(BUCKET).remove(stored);
    throw error;
  }
  await audit('invitation', id, 'received', input.actor.id, { source: input.source });
  return { id, existing: false };
}

export async function getInvitationFileUrl(
  fileId: string,
  actor: InvitationActor,
): Promise<string> {
  const [file] = await sql<{ storage_path: string; invitation_id: string }[]>`
    select storage_path, invitation_id from "InvitationFile" where id = ${fileId}`;
  if (!file) throw new InvitationError('not_found');
  if (!actor.canOpenRegister && (await isRestricted(file.invitation_id))) {
    throw new InvitationError('not_found');
  }
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(file.storage_path, 300);
  if (error || !data) throw new Error(`Signed link failed: ${error?.message}`);
  return data.signedUrl;
}

async function saveProgrammes(
  tx: typeof sql,
  invitationId: string,
  programmes: InvitationDetails['programmes'],
) {
  const keep = programmes.flatMap((item) => (item.id ? [item.id] : []));
  // A programme that already has a decision, message or letter is never dropped.
  await tx`
    delete from "InvitationProgramme" p
    where p.invitation_id = ${invitationId} and not (p.id = any(${keep}::uuid[]))
      and p.attendance = 'pending'
      and not exists (select 1 from "RsvpMessage" m where m.programme_id = p.id)
      and not exists (select 1 from "InvitationLetter" l where l.programme_id = p.id)`;
  for (const [position, item] of programmes.entries()) {
    const values = {
      position,
      title: item.title,
      occasion: item.occasion,
      date: item.date,
      start_time: item.startTime,
      end_time: item.endTime,
      venue: item.venue,
      address: item.address,
      map_url: item.mapUrl,
      invited_as: item.invitedAs,
      person: item.person,
      recipients: tx.json(item.recipients),
    };
    if (item.id) {
      const rows = await tx`
        update "InvitationProgramme" set ${tx(values)}
        where id = ${item.id} and invitation_id = ${invitationId} returning id`;
      if (rows.length === 0) throw new InvitationError('not_found');
    } else {
      await tx`
        insert into "InvitationProgramme" ${tx({ ...values, invitation_id: invitationId })}`;
    }
  }
}

async function readInvitation(id: string, actor: InvitationActor, images: AiImage[]) {
  const invitation = await loadInvitation(id);
  if (invitation.status !== 'to_verify') throw new InvitationError('wrong_status');
  if (await isRestricted(id)) throw new InvitationError('restricted');
  let text = invitation.original_text;
  if (invitation.register_entry_id) {
    const [entry] = await sql<{ from_to: string; subject: string }[]>`
      select from_to, subject from "RegisterEntry"
      where id = ${invitation.register_entry_id}`;
    if (entry && images.length === 0) text = `${entry.subject}\n${entry.from_to}`;
  }
  if (!text.trim() && images.length === 0) throw new InvitationError('incomplete');
  const { details, uncertain } = await readInvitationCard({
    userId: actor.id,
    text,
    images,
    receivedOn: invitation.received_on,
  });
  await sql.begin(async (tx) => {
    const rows = await tx`
      update "Invitation" set language = ${details.language}, organiser = ${details.organiser},
        contact_person = ${details.contactPerson}, contact_phone = ${details.contactPhone},
        contact_email = ${details.contactEmail}, rsvp_by = ${details.rsvpBy},
        remarks = ${details.remarks}, uncertain = ${tx.json(uncertain)}, updated_at = now()
      where id = ${id} and status = 'to_verify' returning id`;
    if (rows.length === 0) throw new InvitationError('wrong_status');
    await tx`delete from "InvitationProgramme" where invitation_id = ${id}`;
    await saveProgrammes(tx as unknown as typeof sql, id, details.programmes);
  });
  await audit('invitation', id, 'read_by_ai', actor.id, { uncertain: uncertain.length });
}

export type PossibleDuplicate = {
  kind: 'invitation' | 'programme';
  id: string;
  title: string;
  date: string;
  time: string;
  place: string;
};

const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/** Same day and a similar name, place or phone number. */
async function findDuplicates(
  invitationId: string,
  phone: string,
  programmes: Array<{ title: string; date: string | null; venue: string }>,
): Promise<PossibleDuplicate[]> {
  const found = new Map<string, PossibleDuplicate>();
  const key = phoneKey(phone);
  for (const item of programmes) {
    if (!item.date) continue;
    const rows = await sql<PossibleDuplicate[]>`
      select 'invitation' as kind, i.id, p.title, p.date::text as date, p.start_time as time,
        p.venue as place
      from "InvitationProgramme" p join "Invitation" i on i.id = p.invitation_id
      where i.id <> ${invitationId} and i.status in ('to_verify', 'verified')
        and p.date = ${item.date}
        and (similarity(p.title, ${item.title}) > 0.35
          or (${item.venue} <> '' and similarity(p.venue, ${item.venue}) > 0.6)
          or (${key.length === 10} and right(regexp_replace(i.contact_phone, '\\D', '', 'g'), 10) = ${key}))
      union all
      select 'programme', d.id, d.title, d.date::text, d.start_time, d.location
      from "DailyProgramme" d
      where d.date = ${item.date}
        and not exists (select 1 from "InvitationProgramme" x where x.daily_programme_id = d.id)
        and (similarity(d.title, ${item.title}) > 0.35
          or (${key.length === 10} and regexp_replace(
            translate(coalesce(d.remarks, ''), '०१२३४५६७८९', '0123456789'), '\\D', '', 'g')
            like ${`%${key}%`}))
      limit 10`;
    for (const row of rows) found.set(row.id, { ...row });
  }
  return [...found.values()];
}

/** Staff confirm the details. This also files the invitation in Inward, once. */
async function verifyInvitation(
  id: string,
  actor: InvitationActor,
  details: InvitationDetails,
  notDuplicate: boolean,
) {
  const invitation = await loadInvitation(id);
  if (invitation.status !== 'to_verify' && invitation.status !== 'verified') {
    throw new InvitationError('wrong_status');
  }
  if (details.programmes.some((item) => !item.date || (!item.venue && !item.address))) {
    throw new InvitationError('incomplete');
  }
  if (invitation.status === 'to_verify' && !notDuplicate) {
    const duplicates = await findDuplicates(id, details.contactPhone, details.programmes);
    if (duplicates.some((item) => item.kind === 'invitation')) {
      throw new InvitationError('possible_duplicate');
    }
  }
  await sql.begin(async (tx) => {
    const [row] = await tx<{ register_entry_id: string | null }[]>`
      update "Invitation" set status = 'verified', language = ${details.language},
        organiser = ${details.organiser}, contact_person = ${details.contactPerson},
        contact_phone = ${details.contactPhone}, contact_email = ${details.contactEmail},
        rsvp_by = ${details.rsvpBy}, remarks = ${details.remarks}, uncertain = '[]'::jsonb,
        verified_by = ${actor.id}, verified_at = now(), updated_at = now()
      where id = ${id} and status in ('to_verify', 'verified')
      returning register_entry_id`;
    if (!row) throw new InvitationError('wrong_status');
    await saveProgrammes(tx as unknown as typeof sql, id, details.programmes);
    if (!row.register_entry_id) {
      const title = details.programmes.map((item) => item.title).join('; ');
      const [entry] = await tx<{ id: string }[]>`
        insert into "RegisterEntry" (type, date, from_to, subject, created_by, created_at, updated_at)
        values ('inward', ${invitation.received_on},
          ${(details.organiser || details.contactPerson || title).slice(0, 500)},
          ${`निमंत्रण: ${title}`.slice(0, 1000)}, ${actor.id}, now(), now())
        returning id`;
      await tx`update "Invitation" set register_entry_id = ${entry.id} where id = ${id}`;
    }
    // A corrected date, time or place must reach the Daily Programme too.
    await tx`
      update "DailyProgramme" d set date = p.date,
        start_time = coalesce(nullif(p.arrival_time, ''), nullif(p.start_time, ''), d.start_time),
        end_time = nullif(p.end_time, ''), title = p.title,
        location = left(concat_ws(', ', nullif(p.venue, ''), nullif(p.address, '')), 255),
        updated_by = ${actor.id}, updated_at = now()
      from "InvitationProgramme" p
      where p.invitation_id = ${id} and p.daily_programme_id = d.id and p.created_programme`;
  });
  await audit(
    'invitation',
    id,
    invitation.status === 'verified' ? 'corrected' : 'verified',
    actor.id,
    { notDuplicate },
  );
}

async function closeInvitation(
  id: string,
  actor: InvitationActor,
  status: 'duplicate' | 'cancelled',
  duplicateOf: string | null,
) {
  if (duplicateOf === id) throw new InvitationError('wrong_status');
  await sql.begin(async (tx) => {
    const busy = await tx`
      select 1 from "InvitationProgramme" p where p.invitation_id = ${id}
        and p.daily_programme_id is not null`;
    // Withdraw the acceptance first, so the Daily Programme is corrected.
    if (busy.length > 0) throw new InvitationError('wrong_status');
    const rows = await tx`
      update "Invitation" set status = ${status}, duplicate_of = ${duplicateOf}, updated_at = now()
      where id = ${id} and status in ('to_verify', 'verified') returning id`;
    if (rows.length === 0) throw new InvitationError('wrong_status');
    await tx`
      update "RsvpMessage" m set status = 'cancelled' from "InvitationProgramme" p
      where p.id = m.programme_id and p.invitation_id = ${id}
        and m.status in ('draft', 'approved')`;
  });
  await audit('invitation', id, status, actor.id, { duplicateOf });
}

// Attendance ---------------------------------------------------------------

async function decideAttendance(
  invitationId: string,
  actor: InvitationActor,
  input: Extract<InvitationAction, { action: 'decide' }>,
) {
  if (!actor.isAdmin) throw new InvitationError('forbidden');
  if (input.attendance === 'representative' && !input.representative) {
    throw new InvitationError('incomplete');
  }
  const { invitation, programme } = await loadVerifiedProgramme(invitationId, input.programmeId);
  const accepted = input.attendance === 'accepted';
  const start = input.arrivalTime || programme.start_time;
  if (accepted && !start) throw new InvitationError('incomplete');

  await sql.begin(async (tx) => {
    const [current] = await tx<ProgrammeRow[]>`
      select ${programmeColumns()} from "InvitationProgramme" p
      where p.id = ${programme.id} for update`;
    let dailyId = current.daily_programme_id;
    let created = current.created_programme;
    if (accepted && dailyId) {
      await tx`
        update "DailyProgramme" set start_time = ${start}, updated_by = ${actor.id},
          updated_at = now()
        where id = ${dailyId}`;
    } else if (accepted && input.dailyProgrammeId) {
      // Staff had already typed this programme, so link it instead of adding it twice.
      const [existing] = await tx<{ id: string }[]>`
        select d.id from "DailyProgramme" d where d.id = ${input.dailyProgrammeId}
          and d.date = ${current.date}
          and not exists (select 1 from "InvitationProgramme" x where x.daily_programme_id = d.id)`;
      if (!existing) throw new InvitationError('not_found');
      dailyId = existing.id;
      created = false;
    } else if (accepted) {
      // The Daily Programme PDF prints remarks, so the phone number stays on the invitation.
      const [daily] = await tx<{ id: string }[]>`
        insert into "DailyProgramme" (date, start_time, end_time, title, location, remarks, person,
          created_by, created_at, updated_at)
        values (${current.date}, ${start}, ${current.end_time || null}, ${current.title},
          ${[current.venue, current.address].filter(Boolean).join(', ').slice(0, 255)},
          ${invitation.contact_person || null}, ${current.person}, ${actor.id}, now(), now())
        returning id`;
      dailyId = daily.id;
      created = true;
    } else if (dailyId) {
      if (created) {
        // Only the entry eOffice added is removed, and never one staff have used.
        const removed = await tx`
          delete from "DailyProgramme" d where d.id = ${dailyId} and d.attended is null
            and not exists (select 1 from "DailyProgrammeAttachment" a where a.programme_id = d.id)
            and not exists (select 1 from "BeneficiaryService" b where b.programme_id = d.id)
          returning d.id`;
        if (removed.length === 0) throw new InvitationError('wrong_status');
      }
      dailyId = null;
      created = false;
    }
    await tx`
      update "InvitationProgramme" set attendance = ${input.attendance},
        arrival_time = ${accepted ? input.arrivalTime : ''},
        representative = ${input.attendance === 'representative' ? input.representative : ''},
        decided_by = ${actor.id}, decided_at = now(),
        daily_programme_id = ${dailyId}, created_programme = ${created}
      where id = ${programme.id}`;
    // Unsent wording about the earlier decision is no longer true.
    await tx`
      update "RsvpMessage" set status = 'cancelled'
      where programme_id = ${programme.id} and status in ('draft', 'approved')
        and kind not in ('acknowledgement', 'details_request')`;
  });
  await audit('invitation', invitationId, 'attendance', actor.id, {
    programmeId: programme.id,
    from: programme.attendance,
    to: input.attendance,
  });
}

// RSVP ---------------------------------------------------------------------

const messagesOf = (programmeIds: string[]) => sql<MessageRow[]>`
  select id, programme_id, kind, locale, body, status, channel, sent_at, reply
  from "RsvpMessage" where programme_id = any(${programmeIds}::uuid[]) order by created_at`;

async function createRsvp(
  invitationId: string,
  actor: InvitationActor,
  input: Extract<InvitationAction, { action: 'rsvp_create' }>,
) {
  const { invitation, programme } = await loadVerifiedProgramme(invitationId, input.programmeId);
  const messages = await messagesOf([programme.id]);
  const sentKinds = messages.filter((m) => m.status === 'sent').map((m) => m.kind);
  if (!allowedRsvpKinds({ attendance: programme.attendance, sentKinds }).includes(input.kind)) {
    throw new InvitationError('wrong_message');
  }
  if (input.kind === 'revised_time' && !programme.arrival_time) {
    throw new InvitationError('incomplete');
  }
  if (messages.some((m) => m.kind === input.kind && (m.status === 'draft' || m.status === 'approved'))) {
    throw new InvitationError('already_exists');
  }
  const body = buildRsvpText(input.kind, input.locale, {
    title: programme.title,
    date: programme.date,
    arrivalTime: programme.arrival_time,
    representative: programme.representative,
    contactName: invitation.contact_person || invitation.organiser,
    person: programme.person,
    condolence: programme.occasion === 'condolence',
  });
  const rows = await sql<{ id: string }[]>`
    insert into "RsvpMessage" (programme_id, kind, locale, body, created_by)
    values (${programme.id}, ${input.kind}, ${input.locale}, ${body}, ${actor.id})
    on conflict do nothing returning id`;
  if (rows.length === 0) throw new InvitationError('already_exists');
  await audit('invitation', invitationId, 'rsvp_prepared', actor.id, { kind: input.kind });
}

async function changeRsvp(
  invitationId: string,
  actor: InvitationActor,
  input: Extract<
    InvitationAction,
    { action: 'rsvp_approve' | 'rsvp_sent' | 'rsvp_cancel' | 'rsvp_reply' }
  >,
) {
  const [message] = await sql<Array<MessageRow & { invitation_status: string }>>`
    select m.id, m.programme_id, m.kind, m.status, i.status as invitation_status
    from "RsvpMessage" m join "InvitationProgramme" p on p.id = m.programme_id
    join "Invitation" i on i.id = p.invitation_id
    where m.id = ${input.messageId} and i.id = ${invitationId}`;
  if (!message) throw new InvitationError('not_found');
  if (message.invitation_status !== 'verified') throw new InvitationError('not_verified');

  let rows: ArrayLike<unknown>;
  switch (input.action) {
    case 'rsvp_approve':
      if (needsApproval(message.kind) && !actor.isAdmin) throw new InvitationError('forbidden');
      rows = await sql`
        update "RsvpMessage" set body = ${input.body}, status = 'approved',
          approved_by = ${actor.id}, approved_at = now()
        where id = ${message.id} and status = 'draft' returning id`;
      break;
    case 'rsvp_sent':
      rows = await sql`
        update "RsvpMessage" set status = ${input.failed ? 'failed' : 'sent'},
          channel = ${input.channel}, sent_by = ${actor.id}, sent_at = now()
        where id = ${message.id} and status = 'approved' returning id`;
      break;
    case 'rsvp_cancel':
      rows = await sql`
        update "RsvpMessage" set status = 'cancelled'
        where id = ${message.id} and status in ('draft', 'approved') returning id`;
      break;
    case 'rsvp_reply':
      rows = await sql`
        update "RsvpMessage" set reply = ${input.reply}, replied_at = now()
        where id = ${message.id} and status = 'sent' returning id`;
      break;
  }
  if (rows.length === 0) throw new InvitationError('wrong_status');
  await audit('invitation', invitationId, input.action, actor.id, {
    kind: message.kind,
    ...(input.action === 'rsvp_sent' ? { channel: input.channel, failed: input.failed } : {}),
  });
}

// Greeting letters ---------------------------------------------------------

async function prepareLetter(
  invitationId: string,
  actor: InvitationActor,
  programmeId: string,
  recipientIndex: number,
) {
  if (!actor.canDraft) throw new InvitationError('forbidden');
  if (await isRestricted(invitationId)) throw new InvitationError('restricted');
  const { invitation, programme } = await loadVerifiedProgramme(invitationId, programmeId);
  if (programme.letter_skip_reason) throw new InvitationError('wrong_status');
  const recipient = programme.recipients[recipientIndex];
  if (!recipient) throw new InvitationError('incomplete');
  // A card with a wedding and a reception still gets one letter per person.
  const [covered] = await sql`
    select 1 from "InvitationLetter" l join "InvitationProgramme" p on p.id = l.programme_id
    join "LetterDraft" d on d.id = l.draft_id and d.status <> 'discarded'
    where p.invitation_id = ${invitationId} and p.id <> ${programme.id}
      and l.recipient_name = ${recipient.name}`;
  if (covered) throw new InvitationError('already_exists');

  // Claim the recipient first, so two clicks never write two letters.
  const [claim] = await sql<{ id: string }[]>`
    insert into "InvitationLetter" as l (programme_id, recipient_name)
    values (${programme.id}, ${recipient.name})
    on conflict (programme_id, recipient_name) do update set created_at = now(), draft_id = null
      where (l.draft_id is null and l.created_at < now() - interval '3 minutes')
        or exists (select 1 from "LetterDraft" d
          where d.id = l.draft_id and d.status = 'discarded')
    returning id`;
  if (!claim) throw new InvitationError('already_exists');
  try {
    const locale = invitation.language === 'en' ? 'en' : 'mr';
    const draft = await generateDraft({
      actor,
      locale,
      instructions: greetingInstructions({ ...programme, organiser: invitation.organiser, recipient }),
      options: { draftType: 'greeting', tone: 'polite', length: 'short', expectedAction: '' },
      projectId: null,
      sources: [],
      fields: greetingLetterFields(recipient, locale),
    });
    await sql`update "InvitationLetter" set draft_id = ${draft.id} where id = ${claim.id}`;
    await audit('invitation', invitationId, 'letter_prepared', actor.id, { draftId: draft.id });
  } catch (error) {
    await sql`delete from "InvitationLetter" where id = ${claim.id} and draft_id is null`;
    throw error;
  }
}

async function letterOf(invitationId: string, letterId: string) {
  const [letter] = await sql<
    Array<{ draft_id: string | null; status: DraftStatus | null; register_entry_id: string | null }>
  >`
    select l.draft_id, d.status, d.register_entry_id
    from "InvitationLetter" l join "InvitationProgramme" p on p.id = l.programme_id
    left join "LetterDraft" d on d.id = l.draft_id
    where l.id = ${letterId} and p.invitation_id = ${invitationId}`;
  if (!letter?.draft_id) throw new InvitationError('not_found');
  return { ...letter, draft_id: letter.draft_id };
}

async function submitLetter(invitationId: string, actor: InvitationActor, letterId: string) {
  const letter = await letterOf(invitationId, letterId);
  const draft = await getDraft(letter.draft_id, actor);
  await submitDraft(letter.draft_id, actor, draft.versions[0].fields);
  await audit('invitation', invitationId, 'letter_submitted', actor.id, { draftId: draft.id });
}

async function skipLetters(
  invitationId: string,
  actor: InvitationActor,
  programmeId: string,
  reason: string,
) {
  if (!actor.isAdmin) throw new InvitationError('forbidden');
  const { programme } = await loadVerifiedProgramme(invitationId, programmeId);
  await sql`
    update "InvitationProgramme" set letter_skip_reason = ${reason || null}
    where id = ${programme.id}`;
  await audit('invitation', invitationId, reason ? 'letter_skipped' : 'letter_required', actor.id, {
    programmeId,
    reason,
  });
}

/** Only a letter that was approved and given an outward number can be sent. */
async function recordDispatch(
  invitationId: string,
  actor: InvitationActor,
  input: Extract<InvitationAction, { action: 'dispatch' }>,
) {
  const letter = await letterOf(invitationId, input.letterId);
  if (letter.status !== 'registered' || !letter.register_entry_id) {
    throw new InvitationError('not_registered');
  }
  await sql`
    insert into "Dispatch" (register_entry_id, mode, status, note, created_by)
    values (${letter.register_entry_id}, ${input.mode}, ${input.status}, ${input.note}, ${actor.id})`;
  await audit('invitation', invitationId, 'letter_dispatch', actor.id, {
    mode: input.mode,
    status: input.status,
  });
}

export async function runInvitationAction(
  id: string,
  actor: InvitationActor,
  input: InvitationAction,
): Promise<void> {
  if (!actor.canOpenRegister && (await isRestricted(id))) throw new InvitationError('not_found');
  switch (input.action) {
    case 'read':
      return readInvitation(id, actor, input.images);
    case 'verify':
      return verifyInvitation(id, actor, input.details, input.notDuplicate);
    case 'mark_duplicate':
      return closeInvitation(id, actor, 'duplicate', input.of);
    case 'cancel':
      return closeInvitation(id, actor, 'cancelled', null);
    case 'decide':
      return decideAttendance(id, actor, input);
    case 'rsvp_create':
      return createRsvp(id, actor, input);
    case 'rsvp_approve':
    case 'rsvp_sent':
    case 'rsvp_cancel':
    case 'rsvp_reply':
      return changeRsvp(id, actor, input);
    case 'letters_prepare':
      return prepareLetter(id, actor, input.programmeId, input.recipientIndex);
    case 'letter_submit':
      return submitLetter(id, actor, input.letterId);
    case 'letters_skip':
      return skipLetters(id, actor, input.programmeId, input.reason);
    case 'dispatch':
      return recordDispatch(id, actor, input);
  }
}

// Bulk approval ------------------------------------------------------------

export async function listLettersForApproval(actor: InvitationActor) {
  if (!actor.isAdmin) throw new InvitationError('forbidden');
  const rows = await sql<
    Array<{
      draft_id: string;
      version: number;
      fields: DraftFields;
      verification: Array<{ kind: string; text: string }>;
      occasion: Occasion;
      title: string;
      own: boolean;
    }>
  >`
    select d.id as draft_id, v.version, v.fields, v.verification, p.occasion, p.title,
      (d.created_by = ${actor.id} or d.submitted_by = ${actor.id}) as own
    from "InvitationLetter" l join "InvitationProgramme" p on p.id = l.programme_id
    join "LetterDraft" d on d.id = l.draft_id and d.status = 'in_review'
    join "LetterDraftVersion" v on v.draft_id = d.id and v.version = d.current_version
    order by p.date, d.updated_at limit 50`;
  return rows.map((row) => {
    const fields = pickDraftFields(row.fields);
    return {
      draftId: row.draft_id,
      version: row.version,
      title: row.title,
      condolence: row.occasion === 'condolence',
      own: row.own,
      to: [fields.toName, fields.toAddress].filter(Boolean).join('\n'),
      subject: fields.subject,
      salutation: fields.salutation,
      paragraphs: draftParagraphs(fields),
      signature: fields.signatureParagraphs,
      verification: row.verification,
    };
  });
}

/** Each letter is approved as the exact version shown. Condolences go one by one. */
export async function approveLetters(
  actor: InvitationActor,
  items: Array<{ draftId: string; version: number }>,
): Promise<{ approved: string[]; failed: Array<{ draftId: string; error: string }> }> {
  if (!actor.isAdmin) throw new InvitationError('forbidden');
  const letters = await sql<{ draft_id: string; occasion: Occasion }[]>`
    select l.draft_id, p.occasion from "InvitationLetter" l
    join "InvitationProgramme" p on p.id = l.programme_id
    where l.draft_id = any(${items.map((item) => item.draftId)}::uuid[])`;
  const occasions = new Map(letters.map((row) => [row.draft_id, row.occasion]));
  if (items.some((item) => !occasions.has(item.draftId))) throw new InvitationError('not_found');
  if (items.length > 1 && [...occasions.values()].includes('condolence')) {
    throw new InvitationError('condolence_bulk');
  }
  const approved: string[] = [];
  const failed: Array<{ draftId: string; error: string }> = [];
  for (const item of items) {
    try {
      await reviewDraft({
        id: item.draftId,
        actor,
        version: item.version,
        decision: 'approve',
        note: '',
      });
      approved.push(item.draftId);
    } catch (error) {
      if (!(error instanceof DraftError)) throw error;
      failed.push({ draftId: item.draftId, error: error.code });
    }
  }
  return { approved, failed };
}

// Reading back -------------------------------------------------------------

export async function getInvitation(id: string, actor: InvitationActor) {
  const [invitation, restricted] = await Promise.all([loadInvitation(id), isRestricted(id)]);
  if (restricted && !actor.canOpenRegister) throw new InvitationError('not_found');
  const programmes = await sql<ProgrammeRow[]>`
    select ${programmeColumns()} from "InvitationProgramme" p
    where p.invitation_id = ${id} order by p.position, p.created_at`;
  const ids = programmes.map((row) => row.id);
  const [files, entryFiles, messages, letters, sameDay, duplicates] = await Promise.all([
    sql<{ id: string; file_name: string; content_type: string }[]>`
      select id, file_name, content_type from "InvitationFile"
      where invitation_id = ${id} order by created_at`,
    sql<{ id: string; file_name: string; file_url: string | null }[]>`
      select a.id, a.file_name, a.file_url from "RegisterAttachment" a
      where a.entry_id = ${invitation.register_entry_id}`,
    messagesOf(ids),
    sql<
      Array<{
        id: string;
        programme_id: string;
        recipient_name: string;
        draft_id: string | null;
        status: DraftStatus | null;
        created_by: string | null;
        fields: DraftFields | null;
        verification: Array<{ kind: string; text: string }> | null;
        ref_no: string | null;
        dispatches: Array<{ mode: string; status: string; sent_on: string; note: string }>;
      }>
    >`
      select l.id, l.programme_id, l.recipient_name, l.draft_id, d.status, d.created_by, v.fields,
        v.verification, e.ref_no,
        coalesce((select jsonb_agg(jsonb_build_object('mode', x.mode, 'status', x.status,
          'sent_on', x.sent_on, 'note', x.note) order by x.created_at)
          from "Dispatch" x where x.register_entry_id = d.register_entry_id), '[]'::jsonb)
          as dispatches
      from "InvitationLetter" l left join "LetterDraft" d on d.id = l.draft_id
      left join "LetterDraftVersion" v on v.draft_id = d.id and v.version = d.current_version
      left join "RegisterEntry" e on e.id = d.register_entry_id
      where l.programme_id = any(${ids}::uuid[]) order by l.created_at`,
    sql<Array<{ id: string; date: string; time: string; title: string; person: string }>>`
      select d.id, d.date::text as date, d.start_time as time, d.title, d.person
      from "DailyProgramme" d
      where d.date = any(${programmes.flatMap((p) => (p.date ? [p.date] : []))}::date[])
      order by d.start_time`,
    invitation.status === 'to_verify' || programmes.some((p) => p.attendance === 'pending')
      ? findDuplicates(id, invitation.contact_phone, programmes)
      : Promise.resolve([]),
  ]);

  return {
    id: invitation.id,
    source: invitation.source,
    status: invitation.status,
    registerEntryId: invitation.register_entry_id,
    receivedOn: invitation.received_on,
    originalText: invitation.original_text,
    language: invitation.language,
    organiser: invitation.organiser,
    contactPerson: invitation.contact_person,
    contactPhone: invitation.contact_phone,
    contactEmail: invitation.contact_email,
    rsvpBy: invitation.rsvp_by,
    remarks: invitation.remarks,
    uncertain: invitation.uncertain,
    restricted,
    duplicates,
    files: [
      ...files.map((file) => ({
        id: file.id,
        name: file.file_name,
        url: `/api/invitations/files/${file.id}`,
      })),
      ...entryFiles.flatMap((file) =>
        file.file_url
          ? [{ id: file.id, name: file.file_name, url: file.file_url }]
          : [],
      ),
    ],
    programmes: programmes.map((row) => {
      const own = messages.filter((message) => message.programme_id === row.id);
      return {
        id: row.id,
        title: row.title,
        occasion: row.occasion,
        date: row.date,
        startTime: row.start_time,
        endTime: row.end_time,
        venue: row.venue,
        address: row.address,
        mapUrl: row.map_url,
        invitedAs: row.invited_as,
        person: row.person,
        recipients: row.recipients,
        attendance: row.attendance,
        arrivalTime: row.arrival_time,
        representative: row.representative,
        dailyProgrammeId: row.daily_programme_id,
        letterSkipReason: row.letter_skip_reason,
        rsvpKinds: allowedRsvpKinds({
          attendance: row.attendance,
          sentKinds: own.filter((m) => m.status === 'sent').map((m) => m.kind),
        }).filter(
          (kind) =>
            !own.some((m) => m.kind === kind && (m.status === 'draft' || m.status === 'approved')),
        ),
        messages: own.map((m) => ({
          id: m.id,
          kind: m.kind,
          body: m.body,
          status: m.status,
          channel: m.channel,
          sentAt: m.sent_at,
          reply: m.reply,
          needsApproval: needsApproval(m.kind),
        })),
        letters: letters
          .filter((letter) => letter.programme_id === row.id)
          .map((letter) => {
            const canOpen = actor.canDraft && (actor.isAdmin || letter.created_by === actor.id);
            const fields = canOpen && letter.fields ? pickDraftFields(letter.fields) : null;
            return {
              id: letter.id,
              recipient: letter.recipient_name,
              draftId: letter.draft_id,
              status: letter.status,
              canOpen,
              refNo: letter.ref_no,
              subject: fields?.subject ?? '',
              paragraphs: fields ? draftParagraphs(fields) : [],
              verification: canOpen ? (letter.verification ?? []) : [],
              dispatches: letter.dispatches,
            };
          }),
        sameDay: sameDay.filter((item) => item.date === row.date && item.id !== row.daily_programme_id),
      };
    }),
    isAdmin: actor.isAdmin,
    canDraft: actor.canDraft,
  };
}
export type InvitationDetail = Awaited<ReturnType<typeof getInvitation>>;

export const INVITATION_VIEWS = [
  'to_verify',
  'decision',
  'rsvp',
  'letters',
  'dispatch',
  'upcoming',
  'all',
] as const;
export type InvitationView = (typeof INVITATION_VIEWS)[number];

type ListRow = {
  id: string;
  status: InvitationRow['status'];
  organiser: string;
  rsvp_by: string | null;
  uncertain: string[];
  received_on: string;
  programmes: Array<{
    title: string;
    date: string | null;
    start_time: string;
    venue: string;
    attendance: Attendance;
    rsvp_open: boolean;
    letter_open: boolean;
    dispatch_open: boolean;
  }> | null;
};

/** Every open step of every invitation, from plain counts. */
export async function listInvitations(canOpenRegister: boolean) {
  const rows = await sql<ListRow[]>`
    select i.id, i.status, i.organiser, i.rsvp_by::text as rsvp_by, i.uncertain,
      i.received_on::text as received_on,
      (select jsonb_agg(jsonb_build_object(
          'title', p.title, 'date', p.date, 'start_time', p.start_time, 'venue', p.venue,
          'attendance', p.attendance,
          'rsvp_open', p.attendance <> 'pending' and not exists (
            select 1 from "RsvpMessage" m where m.programme_id = p.id and m.status = 'sent'
              and (m.kind = case p.attendance when 'accepted' then 'acceptance' else p.attendance end
                or (p.attendance = 'regret' and m.kind = 'cancellation'))),
          'letter_open', p.letter_skip_reason is null and (
            jsonb_array_length(p.recipients) = 0
            or exists (select 1 from jsonb_array_elements(p.recipients) r where not exists (
              select 1 from "InvitationLetter" l join "LetterDraft" d on d.id = l.draft_id
              join "InvitationProgramme" q on q.id = l.programme_id
              where q.invitation_id = i.id and l.recipient_name = r->>'name'
                and d.status = 'registered'))),
          'dispatch_open', exists (select 1 from "InvitationLetter" l
            join "LetterDraft" d on d.id = l.draft_id
            where l.programme_id = p.id and d.status = 'registered' and not exists (
              select 1 from "Dispatch" x where x.register_entry_id = d.register_entry_id
                and x.status <> 'failed'))
        ) order by p.position) from "InvitationProgramme" p where p.invitation_id = i.id) as programmes
    from "Invitation" i
    left join "RegisterEntry" e on e.id = i.register_entry_id
    where ${canOpenRegister} or not coalesce(e.restricted, false)
    order by i.created_at desc limit 500`;
  const now = today();
  const items = rows.map((row) => {
    const programmes = row.programmes ?? [];
    const verified = row.status === 'verified';
    const views: InvitationView[] = ['all'];
    if (row.status === 'to_verify') views.push('to_verify');
    if (verified) {
      if (programmes.some((p) => p.attendance === 'pending')) views.push('decision');
      if (programmes.some((p) => p.rsvp_open)) views.push('rsvp');
      if (programmes.some((p) => p.letter_open)) views.push('letters');
      if (programmes.some((p) => p.dispatch_open)) views.push('dispatch');
      if (programmes.some((p) => p.attendance === 'accepted' && p.date && p.date >= now)) {
        views.push('upcoming');
      }
    }
    return {
      id: row.id,
      status: row.status,
      organiser: row.organiser,
      rsvpBy: row.rsvp_by,
      receivedOn: row.received_on,
      uncertain: row.uncertain.length,
      programmes: programmes.map((p) => ({
        title: p.title,
        date: p.date,
        startTime: p.start_time,
        venue: p.venue,
        attendance: p.attendance,
        letterLate: verified && Boolean(p.date && p.date <= now) && (p.letter_open || p.dispatch_open),
      })),
      views,
    };
  });
  const counts = Object.fromEntries(
    INVITATION_VIEWS.map((view) => [view, items.filter((item) => item.views.includes(view)).length]),
  ) as Record<InvitationView, number>;
  return { items, counts };
}
export type InvitationList = Awaited<ReturnType<typeof listInvitations>>;
