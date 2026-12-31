import 'server-only';

import { sql } from '@/lib/db/postgres';
import { GOV_FOLLOW_UP_CLOSED_STATUSES } from '@/lib/gov-follow-up/constants';
import { audit } from '@/lib/invitations/service';
import { SecretaryError } from './access';

type ClosureRow = {
  id: string;
  status: 'proposed' | 'closed' | 'returned' | 'reopened';
  note: string;
  review_note: string;
  proposed_by: string | null;
  proposer: string | null;
  proposed_at: Date;
  decided_at: Date | null;
  new_records: number;
};

/** Letters and follow-up notes recorded after the matter was closed or last reviewed. */
export const newSinceClosure = () => sql`(
  (select count(*) from "RegisterEntry" e where e.created_at > c.reviewed_until
    and (e.project_id = c.project_id or exists (select 1 from "RegisterEntryProject" x
      where x.entry_id = e.id and x.project_id = c.project_id)))
  + (select count(*) from "GovFollowUpLog" g join "GovFollowUpMatter" m on m.id = g.matter_id
    where m.project_id = c.project_id and g.created_at > c.reviewed_until))::int`;

export async function getClosure(projectId: string) {
  const [[row], [open]] = await Promise.all([
    sql<ClosureRow[]>`
      select c.id, c.status, c.note, c.review_note, c.proposed_by, u.user_id as proposer,
        c.proposed_at, c.decided_at,
        case when c.status = 'closed' then ${newSinceClosure()} else 0 end as new_records
      from "ProjectClosure" c left join "User" u on u.id = c.proposed_by
      where c.project_id = ${projectId} order by c.proposed_at desc limit 1`,
    // What a person should look at before closing. Nothing here blocks them.
    sql<{ follow_ups: number; unanswered: number }[]>`
      select
        (select count(*)::int from "GovFollowUpMatter" m where m.project_id = ${projectId}
          and m.status <> all(${[...GOV_FOLLOW_UP_CLOSED_STATUSES]})) as follow_ups,
        (select count(*)::int from "RegisterEntry" e where e.type = 'outward'
          and e.project_id = ${projectId} and not exists (select 1 from "CorrespondenceLink" l
            where l.to_entry_id = e.id and l.kind = 'reply_to')) as unanswered`,
  ]);
  return {
    openFollowUps: open.follow_ups,
    unanswered: open.unanswered,
    current: row
      ? {
          status: row.status,
          note: row.note,
          reviewNote: row.review_note,
          proposedBy: row.proposed_by,
          proposer: row.proposer,
          proposedAt: row.proposed_at.toISOString(),
          decidedAt: row.decided_at?.toISOString() ?? null,
          newRecords: row.new_records,
        }
      : null,
  };
}
export type Closure = Awaited<ReturnType<typeof getClosure>>;

export async function proposeClosure(projectId: string, userId: string, note: string) {
  const rows = await sql`
    insert into "ProjectClosure" (project_id, note, proposed_by)
    select id, ${note}, ${userId} from "MlaProject" where id = ${projectId}
    on conflict (project_id) where status in ('proposed', 'closed') do nothing returning id`;
  if (rows.length === 0) throw new SecretaryError('wrong_status');
  await audit('project', projectId, 'closure_proposed', userId, { note });
}

/** Closing needs a second person. A closed matter is only ever reopened by a person. */
export async function decideClosure(
  projectId: string,
  actor: { id: string; isAdmin: boolean },
  decision: 'close' | 'return' | 'reopen' | 'keep_closed',
  note: string,
) {
  if (!actor.isAdmin) throw new SecretaryError('forbidden');
  if (decision === 'close') {
    const [own] = await sql`
      select 1 from "ProjectClosure" where project_id = ${projectId} and status = 'proposed'
        and proposed_by = ${actor.id}`;
    if (own) throw new SecretaryError('own_approval');
  }
  const next = { close: 'closed', return: 'returned', reopen: 'reopened', keep_closed: 'closed' };
  const now = decision === 'close' || decision === 'return' ? 'proposed' : 'closed';
  const rows = await sql`
    update "ProjectClosure" set status = ${next[decision]}, review_note = ${note},
      decided_by = ${actor.id}, decided_at = now(),
      reviewed_until = case when ${next[decision]} = 'closed' then now() else reviewed_until end
    where project_id = ${projectId} and status = ${now} returning id`;
  if (rows.length === 0) throw new SecretaryError('wrong_status');
  await audit('project', projectId, `closure_${decision}`, actor.id, { note });
}
