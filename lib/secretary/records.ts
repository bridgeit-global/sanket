import 'server-only';

import { sql } from '@/lib/db/postgres';
import { GOV_FOLLOW_UP_CLOSED_STATUSES } from '@/lib/gov-follow-up/constants';
import type { SecretaryAccess } from './access';
import { dateText, type SourceRecord } from './statements';

export const letterHref = (type: string, refNo: string | null, subject: string, date: string) =>
  `/modules/io-register?${new URLSearchParams({
    tab: type,
    search: refNo || subject.slice(0, 60),
    startDate: date,
    endDate: date,
  })}`;

export const followUpHref = (no: string) =>
  `/modules/gov-follow-up?${new URLSearchParams({ search: no })}`;

export const programmeHref = (date: string) =>
  `/modules/daily-programme?start=${date}&end=${date}`;

const escapeLike = (text: string) => text.replace(/[%_\\]/g, (char) => `\\${char}`);

export type SearchPlan = {
  /** Each group is one idea in several spellings and languages. */
  groups: string[][];
  kinds: Array<'letters' | 'follow_ups' | 'projects' | 'programmes' | 'services'>;
  from: string | null;
  to: string | null;
  openOnly: boolean;
};

type Found = {
  id: string;
  score: number;
  total: number;
  exact: number;
  href: string;
  label: string;
  text: string;
  project_id?: string | null;
};

type LetterRow = {
  id: string;
  type: 'inward' | 'outward';
  date: string;
  ref_no: string | null;
  from_to: string;
  subject: string;
  project: string | null;
  project_id: string | null;
  replied: boolean;
};

const letterFound = (row: LetterRow) => ({
  id: row.id,
  href: letterHref(row.type, row.ref_no, row.subject, row.date),
  label: [row.type === 'inward' ? 'Inward' : 'Outward', row.ref_no, row.date.split('-').reverse().join('/')]
    .filter(Boolean)
    .join(' · '),
  text: [
    `${row.type === 'inward' ? 'Letter received' : 'Letter sent'} on ${dateText(row.date)}`,
    row.ref_no ? `Number: ${row.ref_no}` : '',
    `${row.type === 'inward' ? 'From' : 'To'}: ${row.from_to}`,
    `Subject: ${row.subject}`,
    row.project ? `Project: ${row.project}` : '',
    row.type === 'outward' ? `Reply recorded in eOffice: ${row.replied ? 'yes' : 'no'}` : '',
  ]
    .filter(Boolean)
    .join('\n'),
  project_id: row.project_id,
});

const letterColumns = () => sql`
  e.id, e.type, e.date::text as date, e.ref_no, e.from_to, e.subject, e.project_id,
  (select p.name from "MlaProject" p where p.id = e.project_id) as project,
  exists (select 1 from "CorrespondenceLink" l
    where l.to_entry_id = e.id and l.kind = 'reply_to') as replied`;

/** Letters and follow-up notes of one project, newest first. No restricted letters. */
export async function getProjectRecords(
  projectId: string,
  can: Pick<SecretaryAccess, 'letters' | 'followUps'>,
  limit: number,
) {
  const [letters, logs] = await Promise.all([
    can.letters
      ? sql<LetterRow[]>`
          select ${letterColumns()} from "RegisterEntry" e
          where not e.restricted and (e.project_id = ${projectId} or exists (
            select 1 from "RegisterEntryProject" x
            where x.entry_id = e.id and x.project_id = ${projectId}))
          order by e.date desc, e.created_at desc limit ${limit}`
      : [],
    can.followUps
      ? sql<
          Array<{
            id: string;
            date: string;
            kind: string;
            body: string | null;
            follow_up_no: string;
            subject: string;
            office_name: string | null;
            next_action: string | null;
            next_date: string | null;
          }>
        >`
          select g.id, g.occurred_on::text as date, g.kind, g.body, m.follow_up_no, m.subject,
            g.office_name, g.next_action, g.next_follow_up_on::text as next_date
          from "GovFollowUpLog" g join "GovFollowUpMatter" m on m.id = g.matter_id
          left join "RegisterEntry" e on e.id = m.register_entry_id
          where m.project_id = ${projectId} and not coalesce(e.restricted, false)
          order by g.occurred_on desc, g.created_at desc limit ${limit}`
      : [],
  ]);
  return [
    ...letters.map((row) => ({ ...letterFound(row), kind: 'letter' as const, date: row.date })),
    ...logs.map((row) => ({
      id: row.id,
      kind: 'follow_up' as const,
      date: row.date,
      href: followUpHref(row.follow_up_no),
      label: `${row.follow_up_no} · ${row.date.split('-').reverse().join('/')}`,
      text: [
        `Follow-up ${row.follow_up_no} on ${dateText(row.date)}: ${row.kind.replace(/_/g, ' ')}`,
        `Matter: ${row.subject}`,
        row.office_name ? `Office: ${row.office_name}` : '',
        row.body ? `Note: ${row.body}` : '',
        row.next_action ? `Next action: ${row.next_action}` : '',
        row.next_date ? `Next follow-up: ${dateText(row.next_date)}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      project_id: projectId,
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

type ProjectRow = {
  id: string;
  name: string;
  status: string;
  ward: string | null;
  department: string | null;
  estimated_cost: string | null;
  physical_status: string | null;
  approval_status: string | null;
  remarks: string | null;
  updated: string;
};

const projectColumns = () => sql`
  p.id, p.name, p.status, p.ward, p.department, p.estimated_cost::text as estimated_cost,
  p.physical_status, p.approval_status, p.remarks, p.updated_at::date::text as updated`;

const projectFound = (row: ProjectRow) => ({
  id: row.id,
  href: `/modules/projects/${row.id}`,
  label: row.name.length > 70 ? `${row.name.slice(0, 70)}…` : row.name,
  text: [
    `Project: ${row.name}`,
    `Status: ${row.status}`,
    row.ward ? `Ward: ${row.ward}` : '',
    row.department ? `Department: ${row.department}` : '',
    row.estimated_cost ? `Estimated cost: ${row.estimated_cost}` : '',
    row.physical_status ? `Physical status: ${row.physical_status}` : '',
    row.approval_status ? `Approval: ${row.approval_status}` : '',
    row.remarks ? `Remarks: ${row.remarks}` : '',
    `Project record last changed: ${dateText(row.updated)}`,
  ]
    .filter(Boolean)
    .join('\n'),
});

export async function getProjectRecord(projectId: string) {
  const [row] = await sql<ProjectRow[]>`
    select ${projectColumns()} from "MlaProject" p where p.id = ${projectId}`;
  return row ? projectFound(row) : null;
}

/** Run the plan in SQL. Counts come from the database, never from the AI. */
export async function searchRecords(
  plan: SearchPlan,
  can: SecretaryAccess,
): Promise<SourceRecord[]> {
  const groups = plan.groups
    .map((group) => group.map((term) => term.trim()).filter((term) => term.length > 1).slice(0, 6))
    .filter((group) => group.length > 0)
    .slice(0, 4);
  const anyText = groups.length === 0;
  // One point for every idea found. Records with more of the ideas come first.
  const score = (text: ReturnType<typeof sql>) =>
    anyText
      ? sql`0`
      : groups
          .map(
            (group) =>
              sql`(case when ${text} ilike any(${group.map((term) => `%${escapeLike(term)}%`)}) then 1 else 0 end)`,
          )
          .reduce((sum, part) => sql`${sum} + ${part}`);
  const letterText: ReturnType<typeof sql> = sql`concat_ws(' ', e.subject, e.from_to, e.ref_no, e.officer,
    (select p.name from "MlaProject" p where p.id = e.project_id))`;
  const wants = (kind: SearchPlan['kinds'][number]) =>
    plan.kinds.length === 0 || plan.kinds.includes(kind);
  const least = anyText ? 0 : 1;
  const full = groups.length;
  const from = plan.from ?? '1900-01-01';
  const to = plan.to ?? '2999-12-31';
  /** Total records with every idea, for an exact count. */
  const counted = sql`count(*) over ()::int as total,
    count(*) filter (where score >= ${full}) over ()::int as exact`;

  const [letters, followUps, projects, programmes, services] = await Promise.all([
    can.letters && wants('letters')
      ? sql<Array<LetterRow & { score: number; total: number; exact: number }>>`
          select *, ${counted} from (
            select ${letterColumns()}, ${score(letterText)} as score
            from "RegisterEntry" e
            where not e.restricted and e.date between ${from} and ${to}
              and (${!plan.openOnly} or e.type = 'outward' and not exists (
                select 1 from "CorrespondenceLink" l
                where l.to_entry_id = e.id and l.kind = 'reply_to'))) r
          where score >= ${least} order by score desc, date desc limit 25`
      : [],
    can.followUps && wants('follow_ups')
      ? sql<
          Array<{
            id: string;
            follow_up_no: string;
            subject: string;
            office_name: string | null;
            officer_name: string | null;
            status: string;
            submitted: string | null;
            next_action: string | null;
            next_date: string | null;
            last_date: string | null;
            last_response: string | null;
            score: number;
            total: number;
            exact: number;
          }>
        >`
          select *, ${counted} from (
            select m.id, m.follow_up_no, m.subject, m.office_name, m.officer_name, m.status,
              m.date_submitted::text as submitted, m.next_action,
              m.next_follow_up_on::text as next_date, m.last_follow_up_on::text as last_date,
              m.last_response, ${score(sql`concat_ws(' ', m.follow_up_no, m.subject, m.office_name,
                m.officer_name, m.designation, m.remarks, m.next_action)`)} as score
            from "GovFollowUpMatter" m
            left join "RegisterEntry" e on e.id = m.register_entry_id
            where not coalesce(e.restricted, false)
              and (${!plan.openOnly} or m.status <> all(${[...GOV_FOLLOW_UP_CLOSED_STATUSES]}))) r
          where score >= ${least} order by score desc, next_date nulls last limit 15`
      : [],
    can.projects && wants('projects')
      ? sql<Array<ProjectRow & { score: number; total: number; exact: number }>>`
          select *, ${counted} from (
            select ${projectColumns()}, ${score(sql`concat_ws(' ', p.name, p.ward, p.department,
              p.remarks)`)} as score
            from "MlaProject" p
            where (${!plan.openOnly} or p.status <> 'Completed')) r
          where score >= ${least} order by score desc, updated desc limit 10`
      : [],
    can.programmes && wants('programmes')
      ? sql<
          Array<{
            id: string;
            date: string;
            start_time: string;
            title: string;
            location: string;
            attended: boolean | null;
            score: number;
            total: number;
            exact: number;
          }>
        >`
          select *, ${counted} from (
            select d.id, d.date::text as date, d.start_time, d.title, d.location, d.attended,
              ${score(sql`concat_ws(' ', d.title, d.location)`)} as score
            from "DailyProgramme" d where d.date between ${from} and ${to}) r
          where score >= ${least} order by score desc, abs(date::date - (now() at time zone 'Asia/Kolkata')::date), start_time
          limit 15`
      : [],
    can.services && wants('services')
      ? sql<Array<{ service_name: string; status: string; n: number; unassigned: number; score: number }>>`
          select service_name, status, count(*)::int as n,
            count(*) filter (where assigned_to is null)::int as unassigned,
            ${score(sql`service_name`)} as score
          from "BeneficiaryService" b
          where b.created_at::date between ${from} and ${to}
            and (${!plan.openOnly} or b.status in ('pending', 'in_progress'))
          group by service_name, status having ${score(sql`service_name`)} >= ${least}
          order by score desc, n desc limit 20`
      : [],
  ]);

  const records: SourceRecord[] = [];
  const counters = new Map<string, number>();
  const seen = new Set<string>();
  const add = (prefix: string, kind: SourceRecord['kind'], row: Omit<Found, 'score' | 'total' | 'exact'>) => {
    if (seen.has(row.id)) return;
    seen.add(row.id);
    const number = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, number);
    records.push({
      key: `${prefix}${number}`,
      kind,
      id: row.id,
      label: row.label,
      text: row.text,
      href: row.href,
    });
  };
  const count = (label: string, rows: Array<{ total: number; exact: number }>, href: string) => {
    if (rows.length === 0) return;
    const { total, exact } = rows[0];
    const shown = exact > 0 ? exact : total;
    add('C', 'count', {
      id: `count-${label}`,
      label: `Count: ${shown} ${label}`,
      text: `Count made by eOffice: ${shown} ${label} match ${
        anyText || exact > 0 ? 'the whole search' : 'only part of the search'
      }${anyText ? '' : ` (${groups.map((group) => group.join(' / ')).join(' + ')})`}${
        plan.openOnly && label === 'letters' ? ', sent by us with no reply recorded' : ''
      }. ${Math.min(rows.length, shown)} of them are listed here.`,
      href,
    });
  };

  // The history of the best matching projects matters more than loose matches.
  const best = projects.filter((row) => row.score >= Math.max(1, full)).slice(0, 2);
  const histories = await Promise.all(best.map((row) => getProjectRecords(row.id, can, 12)));

  count('letters', letters, '/modules/io-register');
  count('follow-up matters', followUps, '/modules/gov-follow-up');
  count('projects', projects, '/modules/projects');
  count('programmes', programmes, '/modules/daily-programme');
  for (const row of projects) add('P', 'project', projectFound(row));
  for (const item of histories.flat()) add(item.kind === 'letter' ? 'L' : 'F', item.kind, item);
  for (const row of followUps) {
    add('F', 'follow_up', {
      id: row.id,
      label: `${row.follow_up_no}`,
      href: followUpHref(row.follow_up_no),
      text: [
        `Follow-up matter ${row.follow_up_no}: ${row.subject}`,
        `Status: ${row.status.replace(/_/g, ' ')}`,
        row.office_name ? `Office: ${row.office_name}` : '',
        row.officer_name ? `Officer: ${row.officer_name}` : '',
        row.submitted ? `Submitted: ${dateText(row.submitted)}` : '',
        row.last_date ? `Last follow-up: ${dateText(row.last_date)}` : '',
        row.last_response ? `Last response: ${row.last_response}` : '',
        row.next_action ? `Next action: ${row.next_action}` : '',
        row.next_date ? `Next follow-up: ${dateText(row.next_date)}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
  }
  for (const row of letters) add('L', 'letter', letterFound(row));
  for (const row of programmes) {
    add('D', 'programme', {
      id: row.id,
      label: `${row.date.split('-').reverse().join('/')} ${row.start_time}`,
      href: programmeHref(row.date),
      text: [
        `Programme on ${dateText(row.date)} at ${row.start_time}: ${row.title}`,
        `Place: ${row.location}`,
        `Attendance: ${row.attended === null ? 'not recorded' : row.attended ? 'attended' : 'not attended'}`,
      ].join('\n'),
    });
  }
  if (services.length > 0) {
    add('C', 'count', {
      id: 'count-services',
      label: 'Beneficiary requests',
      href: '/modules/operator',
      text: `Beneficiary requests counted by eOffice:\n${services
        .map(
          (row) =>
            `${row.service_name}: ${row.n} ${row.status.replace(/_/g, ' ')}, ${row.unassigned} with no staff member`,
        )
        .join('\n')}`,
    });
  }
  return records;
}
