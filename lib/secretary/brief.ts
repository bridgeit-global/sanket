import 'server-only';

import { sql } from '@/lib/db/postgres';
import { GOV_FOLLOW_UP_CLOSED_STATUSES } from '@/lib/gov-follow-up/constants';
import { listInvitations } from '@/lib/invitations/service';
import type { SecretaryActor } from './access';
import { newSinceClosure } from './closure';
import { followUpHref, letterHref, programmeHref } from './records';

export type BriefItem = { title: string; detail: string; href: string };
export type BriefSection = { key: string; count: number; href: string; items: BriefItem[] };

const SHOWN = 5;
const INVITATIONS = '/modules/daily-programme/invitations';
const day = (date: string | null) => (date ? date.split('-').reverse().join('/') : '');
const join = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' · ');

/**
 * Morning brief. Every figure is a plain database count with a link to the
 * records behind it. No AI is used, so it is free and cannot be wrong in words.
 */
export async function getBrief(actor: SecretaryActor): Promise<{ date: string; sections: BriefSection[] }> {
  const { can } = actor;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const closed = [...GOV_FOLLOW_UP_CLOSED_STATUSES];
  type Row = { total: number };

  const [programmes, invitations, drafts, dueMatters, inward, unanswered, quiet, services, closures] =
    await Promise.all([
      can.programmes
        ? sql<Array<Row & { start_time: string; title: string; location: string }>>`
            select count(*) over ()::int as total, start_time, title, location
            from "DailyProgramme" where date = ${today} order by start_time limit 30`
        : [],
      can.programmes || can.letters ? listInvitations(can.letters) : null,
      can.drafts && actor.isAdmin
        ? sql<Array<Row & { id: string; subject: string; author: string | null }>>`
            select count(*) over ()::int as total, d.id, v.fields->>'subject' as subject,
              u.user_id as author
            from "LetterDraft" d
            join "LetterDraftVersion" v on v.draft_id = d.id and v.version = d.current_version
            left join "User" u on u.id = d.submitted_by
            where d.status = 'in_review' and d.submitted_by is distinct from ${actor.id}
              and d.created_by is distinct from ${actor.id}
            order by d.updated_at limit ${SHOWN}`
        : [],
      can.followUps
        ? sql<Array<Row & { no: string; subject: string; office: string | null; due: string }>>`
            select count(*) over ()::int as total, m.follow_up_no as no,
              case when e.restricted then '' else m.subject end as subject, m.office_name as office,
              m.next_follow_up_on::text as due
            from "GovFollowUpMatter" m left join "RegisterEntry" e on e.id = m.register_entry_id
            where m.next_follow_up_on <= ${today} and m.status <> all(${closed})
            order by m.next_follow_up_on limit ${SHOWN}`
        : [],
      can.letters
        ? sql<Array<Row & { date: string; from_to: string; subject: string }>>`
            select count(*) over ()::int as total, e.date::text as date, e.from_to, e.subject
            from "RegisterEntry" e
            where e.type = 'inward' and not e.restricted and e.created_at > now() - interval '2 days'
            order by e.created_at desc limit ${SHOWN}`
        : [],
      can.letters
        ? sql<Array<Row & { date: string; ref_no: string | null; from_to: string; subject: string }>>`
            select count(*) over ()::int as total, e.date::text as date, e.ref_no, e.from_to, e.subject
            from "RegisterEntry" e
            where e.type = 'outward' and not e.restricted
              and e.date between ${today}::date - 90 and ${today}::date - 30
              and not exists (select 1 from "CorrespondenceLink" l
                where l.to_entry_id = e.id and l.kind = 'reply_to')
              and not exists (select 1 from "InvitationLetter" i
                join "LetterDraft" d on d.id = i.draft_id where d.register_entry_id = e.id)
            order by e.date limit ${SHOWN}`
        : [],
      can.projects
        ? sql<Array<Row & { id: string; name: string; last: string }>>`
            select count(*) over ()::int as total, id, name, last::date::text as last from (
              select p.id, p.name, greatest(p.updated_at,
                (select max(e.created_at) from "RegisterEntry" e where e.project_id = p.id),
                (select max(g.created_at) from "GovFollowUpLog" g
                  join "GovFollowUpMatter" m on m.id = g.matter_id where m.project_id = p.id)) as last
              from "MlaProject" p where p.status = 'In Progress') r
            where last < now() - interval '60 days' order by last limit ${SHOWN}`
        : [],
      can.services
        ? sql<Array<{ service_name: string; n: number; unassigned: number; total: number; none: number }>>`
            select service_name, count(*)::int as n,
              count(*) filter (where assigned_to is null)::int as unassigned,
              (sum(count(*)) over ())::int as total,
              (sum(count(*) filter (where assigned_to is null)) over ())::int as none
            from "BeneficiaryService" where status = 'pending'
            group by 1 order by 2 desc limit ${SHOWN}`
        : [],
      can.projects
        ? sql<Array<{ id: string; name: string; status: string; proposed_by: string | null; fresh: number }>>`
            select p.id, p.name, c.status, c.proposed_by,
              case when c.status = 'closed' then ${newSinceClosure()} else 0 end as fresh
            from "ProjectClosure" c join "MlaProject" p on p.id = c.project_id
            where c.status in ('proposed', 'closed')`
        : [],
    ]);

  const sections: BriefSection[] = [];
  const add = (key: string, count: number, href: string, items: BriefItem[]) => {
    if (count > 0) sections.push({ key, count, href, items: items.slice(0, SHOWN) });
  };

  if (can.programmes) {
    sections.push({
      key: 'programmes',
      count: programmes[0]?.total ?? 0,
      href: programmeHref(today),
      items: programmes.map((row) => ({
        title: row.title,
        detail: join(row.start_time, row.location),
        href: programmeHref(today),
      })),
    });
  }
  if (invitations) {
    const soon = new Date(`${today}T00:00:00Z`);
    soon.setUTCDate(soon.getUTCDate() + 3);
    const limit = soon.toISOString().slice(0, 10);
    const { items } = invitations;
    const list = (key: string, view: string, rows: typeof items) =>
      add(
        key,
        rows.length,
        `${INVITATIONS}?view=${view}`,
        rows.map((row) => ({
          title: row.programmes.map((p) => p.title).join('; ') || row.organiser || '–',
          detail: join(row.organiser, day(row.programmes[0]?.date ?? null)),
          href: `${INVITATIONS}?id=${row.id}`,
        })),
      );
    const open = items.filter((row) => row.status === 'to_verify' || row.status === 'verified');
    list(
      'rsvpDue',
      'all',
      open.filter(
        (row) =>
          row.rsvpBy &&
          row.rsvpBy <= limit &&
          (row.views.includes('to_verify') || row.views.includes('decision') || row.views.includes('rsvp')),
      ),
    );
    list('invitationsToCheck', 'to_verify', open.filter((row) => row.views.includes('to_verify')));
    list('invitationsToDecide', 'decision', open.filter((row) => row.views.includes('decision')));
    list('rsvpToSend', 'rsvp', open.filter((row) => row.views.includes('rsvp')));
    list(
      'lettersLate',
      'letters',
      open.filter((row) => row.programmes.some((programme) => programme.letterLate)),
    );
  }
  add(
    'approvals',
    drafts[0]?.total ?? 0,
    '/modules/draft-letters',
    drafts.map((row) => ({
      title: row.subject,
      detail: row.author ?? '',
      href: '/modules/draft-letters',
    })),
  );
  const awaiting = closures.filter((row) => row.status === 'proposed' && row.proposed_by !== actor.id);
  const projectItem = (row: { id: string; name: string }) => ({
    title: row.name,
    detail: '',
    href: `/modules/projects/${row.id}`,
  });
  if (actor.isAdmin) add('closures', awaiting.length, '/modules/projects', awaiting.map(projectItem));
  const reopened = closures.filter((row) => row.fresh > 0);
  add('reopen', reopened.length, '/modules/projects', reopened.map(projectItem));
  add(
    'followUps',
    dueMatters[0]?.total ?? 0,
    '/modules/gov-follow-up',
    dueMatters.map((row) => ({
      title: row.subject || row.no,
      detail: join(row.no, row.office, day(row.due)),
      href: followUpHref(row.no),
    })),
  );
  add(
    'inward',
    inward[0]?.total ?? 0,
    '/modules/io-register?tab=inward',
    inward.map((row) => ({
      title: row.subject,
      detail: join(day(row.date), row.from_to),
      href: letterHref('inward', null, row.subject, row.date),
    })),
  );
  add(
    'unanswered',
    unanswered[0]?.total ?? 0,
    '/modules/io-register?tab=outward',
    unanswered.map((row) => ({
      title: row.subject,
      detail: join(row.ref_no, day(row.date), row.from_to),
      href: letterHref('outward', row.ref_no, row.subject, row.date),
    })),
  );
  add(
    'quietProjects',
    quiet[0]?.total ?? 0,
    '/modules/projects',
    quiet.map((row) => ({ title: row.name, detail: day(row.last), href: `/modules/projects/${row.id}` })),
  );
  const servicesHref = '/modules/operator';
  add(
    'servicesPending',
    services[0]?.total ?? 0,
    servicesHref,
    services.map((row) => ({ title: row.service_name, detail: String(row.n), href: servicesHref })),
  );
  add('servicesUnassigned', services[0]?.none ?? 0, servicesHref, []);
  return { date: today, sections };
}
export type Brief = Awaited<ReturnType<typeof getBrief>>;
