-- AI correspondence, first release: letter links, secondary projects, AI drafts
-- with human approval, and a usage log for the AI gateway.

-- The app only talks to Postgres as the service role. Nothing uses the public
-- anon/authenticated roles on these tables, so they must not have rights here.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

create extension if not exists pg_trgm;

-- Restricted letters are never sent to outside AI services.
alter table public."RegisterEntry"
  add column if not exists restricted boolean not null default false;

-- RegisterEntry.project_id stays the main project. This holds the others.
create table if not exists public."RegisterEntryProject" (
  entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  project_id uuid not null references public."MlaProject"(id) on delete cascade,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (entry_id, project_id)
);
create index if not exists idx_register_entry_project_project
  on public."RegisterEntryProject" (project_id);

create table if not exists public."CorrespondenceLink" (
  id uuid primary key default gen_random_uuid(),
  from_entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  to_entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  kind text not null check (kind in ('reply_to', 'reminder_of', 'refers_to', 'encloses')),
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_entry_id <> to_entry_id),
  unique (from_entry_id, to_entry_id, kind)
);
create index if not exists idx_correspondence_link_to
  on public."CorrespondenceLink" (to_entry_id);

create table if not exists public."LetterDraft" (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'registered', 'discarded')),
  locale text not null check (locale in ('mr', 'en')),
  subject text not null default '',
  instructions text not null,
  options jsonb not null default '{}'::jsonb,
  project_id uuid references public."MlaProject"(id) on delete set null,
  current_version integer not null default 0,
  submitted_by uuid references public."User"(id) on delete set null,
  approved_version integer,
  approved_hash text,
  approved_by uuid references public."User"(id) on delete set null,
  approved_at timestamptz,
  review_note text,
  register_entry_id uuid references public."RegisterEntry"(id) on delete set null,
  created_by uuid not null references public."User"(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_letter_draft_created_by
  on public."LetterDraft" (created_by, updated_at desc);
create index if not exists idx_letter_draft_status on public."LetterDraft" (status);
create unique index if not exists idx_letter_draft_register_entry
  on public."LetterDraft" (register_entry_id) where register_entry_id is not null;

create table if not exists public."LetterDraftVersion" (
  draft_id uuid not null references public."LetterDraft"(id) on delete cascade,
  version integer not null,
  origin text not null check (origin in ('ai', 'staff')),
  action text not null,
  instruction text,
  fields jsonb not null,
  content_hash text not null,
  verification jsonb not null default '[]'::jsonb,
  created_by uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (draft_id, version)
);

create table if not exists public."LetterDraftSource" (
  draft_id uuid not null references public."LetterDraft"(id) on delete cascade,
  entry_id uuid not null references public."RegisterEntry"(id) on delete cascade,
  role text not null check (role in ('reference', 'enclosure', 'both', 'background')),
  primary key (draft_id, entry_id)
);

create table if not exists public."LetterDraftEvent" (
  id bigint generated always as identity primary key,
  draft_id uuid not null references public."LetterDraft"(id) on delete cascade,
  kind text not null,
  version integer,
  note text,
  actor_id uuid references public."User"(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_letter_draft_event_draft
  on public."LetterDraftEvent" (draft_id, id);

-- Usage log. Letter text is deliberately not stored here.
create table if not exists public."AiRun" (
  id uuid primary key default gen_random_uuid(),
  purpose text not null,
  model text not null,
  status text not null default 'started'
    check (status in ('started', 'ok', 'error')),
  user_id uuid references public."User"(id) on delete set null,
  draft_id uuid references public."LetterDraft"(id) on delete set null,
  input_tokens integer,
  output_tokens integer,
  -- Holds an estimate while running, so parallel requests respect the limit.
  cost_usd numeric(12, 6) not null default 0,
  error_code text,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_run_created_at on public."AiRun" (created_at);

create table if not exists public."AiSetting" (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public."AiSetting" (key, value) values
  ('enabled', 'true'::jsonb),
  ('monthly_limit_usd', '25'::jsonb),
  ('draft_model', '"anthropic/claude-sonnet-5.6"'::jsonb)
on conflict (key) do nothing;

alter table public."RegisterEntryProject" enable row level security;
alter table public."CorrespondenceLink" enable row level security;
alter table public."LetterDraft" enable row level security;
alter table public."LetterDraftVersion" enable row level security;
alter table public."LetterDraftSource" enable row level security;
alter table public."LetterDraftEvent" enable row level security;
alter table public."AiRun" enable row level security;
alter table public."AiSetting" enable row level security;
