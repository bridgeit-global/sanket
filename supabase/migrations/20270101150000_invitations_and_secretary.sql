-- Invitations with RSVP and greeting letters, and the AI secretary.
-- One invitation is one record. It points to its Inward entry and, once
-- accepted, to its Daily Programme entry.

create table if not exists public."Invitation" (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('card', 'text', 'phone', 'inward')),
  status text not null default 'to_verify'
    check (status in ('to_verify', 'verified', 'duplicate', 'cancelled')),
  register_entry_id uuid references public."RegisterEntry"(id) on delete set null,
  duplicate_of uuid references public."Invitation"(id) on delete set null,
  received_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  original_text text not null default '',
  language text not null default 'mr' check (language in ('mr', 'hi', 'en', 'ur')),
  organiser text not null default '',
  contact_person text not null default '',
  contact_phone text not null default '',
  contact_email text not null default '',
  rsvp_by date,
  remarks text not null default '',
  -- Names of fields the reader was unsure about. Cleared when staff verify.
  uncertain jsonb not null default '[]'::jsonb,
  verified_by uuid references public."User"(id) on delete set null,
  verified_at timestamptz,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_invitation_status on public."Invitation" (status, created_at desc);
create unique index if not exists idx_invitation_register_entry
  on public."Invitation" (register_entry_id) where register_entry_id is not null;

create table if not exists public."InvitationFile" (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public."Invitation"(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  content_type text not null,
  size_bytes integer not null,
  sha256 text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_invitation_file_invitation
  on public."InvitationFile" (invitation_id);
create index if not exists idx_invitation_file_sha on public."InvitationFile" (sha256);

create table if not exists public."InvitationProgramme" (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public."Invitation"(id) on delete cascade,
  position integer not null default 0,
  title text not null,
  occasion text not null default 'other',
  date date,
  start_time text not null default '',
  end_time text not null default '',
  venue text not null default '',
  address text not null default '',
  map_url text not null default '',
  invited_as text not null default '',
  -- [{ "name", "designation", "address" }] for the greeting letters.
  recipients jsonb not null default '[]'::jsonb,
  person text not null default 'SANA' check (person in ('SANA', 'NAWAB')),
  attendance text not null default 'pending'
    check (attendance in ('pending', 'accepted', 'tentative', 'regret', 'representative')),
  arrival_time text not null default '',
  representative text not null default '',
  decided_by uuid references public."User"(id) on delete set null,
  decided_at timestamptz,
  daily_programme_id uuid references public."DailyProgramme"(id) on delete set null,
  -- False when staff had already typed the entry and it was only linked.
  created_programme boolean not null default false,
  -- Set only when an admin decides that no greeting letter is needed.
  letter_skip_reason text,
  created_at timestamptz not null default now()
);
create index if not exists idx_invitation_programme_invitation
  on public."InvitationProgramme" (invitation_id, position);
create index if not exists idx_invitation_programme_date on public."InvitationProgramme" (date);

create table if not exists public."RsvpMessage" (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public."InvitationProgramme"(id) on delete cascade,
  kind text not null check (kind in ('acknowledgement', 'acceptance', 'tentative', 'regret',
    'representative', 'revised_time', 'cancellation', 'details_request')),
  locale text not null check (locale in ('mr', 'hi', 'en')),
  body text not null,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'sent', 'failed', 'cancelled')),
  channel text check (channel in ('whatsapp', 'sms', 'email', 'phone', 'in_person')),
  approved_by uuid references public."User"(id) on delete set null,
  approved_at timestamptz,
  sent_by uuid references public."User"(id) on delete set null,
  sent_at timestamptz,
  reply text not null default '',
  replied_at timestamptz,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_rsvp_message_programme on public."RsvpMessage" (programme_id);
-- One live message of a kind, so an organiser is never told the same thing twice.
create unique index if not exists idx_rsvp_message_once on public."RsvpMessage" (programme_id, kind)
  where status in ('draft', 'approved', 'sent') and kind not in ('revised_time', 'details_request');

-- The text and its approval live in LetterDraft. This says whom it is for.
create table if not exists public."InvitationLetter" (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public."InvitationProgramme"(id) on delete cascade,
  recipient_name text not null,
  draft_id uuid references public."LetterDraft"(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (programme_id, recipient_name)
);

-- One row per letter and delivery method.
create table if not exists public."Dispatch" (
  id uuid primary key default gen_random_uuid(),
  register_entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  mode text not null
    check (mode in ('whatsapp', 'email', 'post', 'hand', 'representative', 'in_person')),
  status text not null default 'sent' check (status in ('sent', 'delivered', 'failed')),
  note text not null default '',
  sent_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_dispatch_register_entry on public."Dispatch" (register_entry_id);

create table if not exists public."AuditEvent" (
  id bigint generated always as identity primary key,
  record_type text not null,
  record_id uuid not null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  actor_id uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_event_record
  on public."AuditEvent" (record_type, record_id, id);

-- AI secretary -------------------------------------------------------------

create table if not exists public."ProjectFileNote" (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public."MlaProject"(id) on delete cascade,
  content jsonb not null,
  -- Changes when any record behind the note changes.
  source_hash text not null,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_project_file_note_project
  on public."ProjectFileNote" (project_id, created_at desc);

create table if not exists public."ProjectClosure" (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public."MlaProject"(id) on delete cascade,
  status text not null default 'proposed'
    check (status in ('proposed', 'closed', 'returned', 'reopened')),
  note text not null,
  review_note text not null default '',
  proposed_by uuid references public."User"(id) on delete set null,
  proposed_at timestamptz not null default now(),
  decided_by uuid references public."User"(id) on delete set null,
  decided_at timestamptz,
  -- Letters recorded after this moment ask for a reopening review.
  reviewed_until timestamptz
);
create unique index if not exists idx_project_closure_live
  on public."ProjectClosure" (project_id) where status in ('proposed', 'closed');

create table if not exists public."ReplyCheck" (
  id uuid primary key default gen_random_uuid(),
  reply_entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  original_entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  result jsonb not null,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_reply_check_reply
  on public."ReplyCheck" (reply_entry_id, created_at desc);

insert into public."AiSetting" (key, value)
values ('read_model', '"google/gemini-3.8-flash"'::jsonb)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public)
values ('invitations', 'invitations', false)
on conflict (id) do nothing;

insert into public."RoleModulePermissions" (role_id, module_key, has_access, created_at, updated_at)
select id, 'ai-secretary', true, now(), now() from public."Role" where name = 'admin'
on conflict (role_id, module_key) do nothing;

alter table public."Invitation" enable row level security;
alter table public."InvitationFile" enable row level security;
alter table public."InvitationProgramme" enable row level security;
alter table public."RsvpMessage" enable row level security;
alter table public."InvitationLetter" enable row level security;
alter table public."Dispatch" enable row level security;
alter table public."AuditEvent" enable row level security;
alter table public."ProjectFileNote" enable row level security;
alter table public."ProjectClosure" enable row level security;
alter table public."ReplyCheck" enable row level security;
