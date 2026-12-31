import 'server-only';

import { sql } from '@/lib/db/postgres';
import { rateMatch, type MatchReason, type MatchStrength } from './match';

export const LINK_KINDS = ['reply_to', 'reminder_of', 'refers_to', 'encloses'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export type EntrySummary = {
  id: string;
  type: 'inward' | 'outward';
  date: string;
  refNo: string | null;
  fromTo: string;
  subject: string;
  documentType: string | null;
  projectId: string | null;
  restricted: boolean;
};

type EntryRow = {
  id: string;
  type: 'inward' | 'outward';
  date: string;
  ref_no: string | null;
  from_to: string;
  subject: string;
  document_type: string | null;
  project_id: string | null;
  restricted: boolean;
};

const toEntry = (row: EntryRow): EntrySummary => ({
  id: row.id,
  type: row.type,
  date: row.date,
  refNo: row.ref_no,
  fromTo: row.from_to,
  subject: row.subject,
  documentType: row.document_type,
  projectId: row.project_id,
  restricted: row.restricted,
});

const entryColumns = () => sql`
  e.id, e.type, e.date::text as date, e.ref_no, e.from_to, e.subject,
  e.document_type, e.project_id, e.restricted`;

export async function getEntriesByIds(ids: string[]): Promise<EntrySummary[]> {
  if (ids.length === 0) return [];
  const rows = await sql<EntryRow[]>`
    select ${entryColumns()} from "RegisterEntry" e
    where e.id = any(${ids}::uuid[]) order by e.date, e.created_at`;
  return rows.map(toEntry);
}

export type EntrySuggestion = EntrySummary & {
  strength: MatchStrength;
  reasons: MatchReason[];
};

/** Related letters with the reason for each. Nothing is linked automatically. */
export async function suggestRelatedEntries(input: {
  subject: string;
  text: string;
  office?: string;
  projectId?: string | null;
  matterId?: string | null;
  excludeIds?: string[];
  includeRestricted: boolean;
  limit?: number;
}): Promise<EntrySuggestion[]> {
  const rows = await sql<
    Array<
      EntryRow & {
        same_matter: boolean;
        same_project: boolean;
        subject_similarity: number;
        office_similarity: number;
      }
    >
  >`
    select ${entryColumns()},
      coalesce(e.gov_follow_up_matter_id = ${input.matterId ?? null}::uuid, false) as same_matter,
      (coalesce(e.project_id = ${input.projectId ?? null}::uuid, false) or exists (
        select 1 from "RegisterEntryProject" p
        where p.entry_id = e.id and p.project_id = ${input.projectId ?? null}::uuid
      )) as same_project,
      similarity(e.subject, ${input.subject}) as subject_similarity,
      similarity(e.from_to, ${input.office ?? ''}) as office_similarity
    from "RegisterEntry" e
    where not (e.id = any(${input.excludeIds ?? []}::uuid[]))
      and (${input.includeRestricted} or not e.restricted)`;
  return rows
    .flatMap((row) => {
      const rated = rateMatch(input.text, {
        refNo: row.ref_no,
        date: row.date,
        sameMatter: row.same_matter,
        sameProject: row.same_project,
        subjectSimilarity: row.subject_similarity,
        officeSimilarity: row.office_similarity,
      });
      return rated ? [{ row, rated }] : [];
    })
    .sort((a, b) => b.rated.score - a.rated.score || (a.row.date < b.row.date ? 1 : -1))
    .slice(0, input.limit ?? 8)
    .map(({ row, rated }) => ({
      ...toEntry(row),
      strength: rated.strength,
      reasons: rated.reasons,
    }));
}

export async function searchEntries(
  query: string,
  includeRestricted: boolean,
): Promise<EntrySummary[]> {
  const pattern = `%${query.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
  const rows = await sql<EntryRow[]>`
    select ${entryColumns()} from "RegisterEntry" e
    where (e.subject ilike ${pattern} or e.ref_no ilike ${pattern} or e.from_to ilike ${pattern})
      and (${includeRestricted} or not e.restricted)
    order by e.date desc limit 15`;
  return rows.map(toEntry);
}

export type EntryLink = {
  id: string;
  kind: LinkKind;
  /** outgoing: this letter refers to the other one. */
  direction: 'outgoing' | 'incoming';
  entry: EntrySummary;
};

export async function getEntryLinks(entryId: string): Promise<{
  links: EntryLink[];
  projects: Array<{ id: string; name: string }>;
}> {
  const links = await sql<Array<EntryRow & { link_id: string; kind: LinkKind; outgoing: boolean }>>`
    select ${entryColumns()}, l.id as link_id, l.kind, (l.from_entry_id = ${entryId}) as outgoing
    from "CorrespondenceLink" l
    join "RegisterEntry" e
      on e.id = case when l.from_entry_id = ${entryId} then l.to_entry_id else l.from_entry_id end
    where l.from_entry_id = ${entryId} or l.to_entry_id = ${entryId}
    order by e.date`;
  const projects = await sql<Array<{ id: string; name: string }>>`
    select p.id, p.name from "RegisterEntryProject" r
    join "MlaProject" p on p.id = r.project_id
    where r.entry_id = ${entryId} order by p.name`;
  return {
    links: links.map((row) => ({
      id: row.link_id,
      kind: row.kind,
      direction: row.outgoing ? 'outgoing' : 'incoming',
      entry: toEntry(row),
    })),
    projects: projects.map(({ id, name }) => ({ id, name })),
  };
}

export async function addEntryLink(input: {
  fromEntryId: string;
  toEntryId: string;
  kind: LinkKind;
  userId: string;
}): Promise<void> {
  await sql`
    insert into "CorrespondenceLink" (from_entry_id, to_entry_id, kind, created_by)
    values (${input.fromEntryId}, ${input.toEntryId}, ${input.kind}, ${input.userId})
    on conflict do nothing`;
}

export async function removeEntryLink(entryId: string, linkId: string): Promise<void> {
  await sql`
    delete from "CorrespondenceLink"
    where id = ${linkId} and (from_entry_id = ${entryId} or to_entry_id = ${entryId})`;
}

/** The main project is kept on the entry itself, so it is never added here. */
export async function addEntryProject(input: {
  entryId: string;
  projectId: string;
  userId: string;
}): Promise<void> {
  await sql`
    insert into "RegisterEntryProject" (entry_id, project_id, created_by)
    select e.id, ${input.projectId}, ${input.userId} from "RegisterEntry" e
    where e.id = ${input.entryId} and e.project_id is distinct from ${input.projectId}::uuid
    on conflict do nothing`;
}

export async function removeEntryProject(entryId: string, projectId: string): Promise<void> {
  await sql`
    delete from "RegisterEntryProject"
    where entry_id = ${entryId} and project_id = ${projectId}`;
}

export async function setEntryRestricted(entryId: string, restricted: boolean): Promise<void> {
  await sql`
    update "RegisterEntry" set restricted = ${restricted}, updated_at = now()
    where id = ${entryId}`;
}

export type TimelineItem = {
  id: string;
  kind: 'inward' | 'outward' | 'follow_up';
  date: string;
  title: string;
  detail: string | null;
  refNo: string | null;
  /** The letter belongs mainly to another project. */
  secondary: boolean;
  /** Only the date and type may be shown. */
  hidden: boolean;
  linkCount: number;
};

/** Everything recorded for a project, newest first. */
export async function getProjectTimeline(
  projectId: string,
  canSeeRestricted: boolean,
): Promise<TimelineItem[]> {
  const rows = await sql<
    Array<{
      id: string;
      kind: TimelineItem['kind'];
      date: string;
      title: string;
      detail: string | null;
      ref_no: string | null;
      secondary: boolean;
      hidden: boolean;
      link_count: number;
    }>
  >`
    select e.id, e.type as kind, e.date::text as date, e.subject as title, e.from_to as detail,
      e.ref_no, (e.project_id is distinct from ${projectId}::uuid) as secondary,
      (e.restricted and not ${canSeeRestricted}) as hidden,
      (select count(*)::int from "CorrespondenceLink" l
        where l.from_entry_id = e.id or l.to_entry_id = e.id) as link_count,
      e.created_at
    from "RegisterEntry" e
    where e.project_id = ${projectId} or exists (
      select 1 from "RegisterEntryProject" p
      where p.entry_id = e.id and p.project_id = ${projectId})
    union all
    select g.id, 'follow_up', g.occurred_on::text, m.subject, g.body, m.follow_up_no,
      false, false, 0, g.created_at
    from "GovFollowUpLog" g join "GovFollowUpMatter" m on m.id = g.matter_id
    where m.project_id = ${projectId}
    order by date desc, created_at desc
    limit 500`;
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    date: row.date,
    title: row.hidden ? '' : row.title,
    detail: row.hidden ? null : row.detail,
    refNo: row.hidden ? null : row.ref_no,
    secondary: row.secondary,
    hidden: row.hidden,
    linkCount: row.link_count,
  }));
}
