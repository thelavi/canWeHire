create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- users: app accounts (next-auth credentials provider reads from here)
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists users_email_idx on public.users (email);

-- ---------------------------------------------------------------------------
-- app_config: encrypted key/value store for API keys + OAuth client secrets
-- Values encrypted client-side (Node) with AES-256-GCM using MASTER_KEY env.
-- ---------------------------------------------------------------------------
create table if not exists public.app_config (
  key text primary key,
  value_encrypted bytea not null,
  iv bytea not null,
  auth_tag bytea not null,
  description text,
  is_secret boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- user_oauth_tokens: per-user encrypted Google refresh + access tokens
-- ---------------------------------------------------------------------------
create table if not exists public.user_oauth_tokens (
  user_id uuid not null references public.users(id) on delete cascade,
  provider text not null,
  refresh_token_encrypted bytea not null,
  refresh_token_iv bytea not null,
  refresh_token_auth_tag bytea not null,
  access_token_encrypted bytea,
  access_token_iv bytea,
  access_token_auth_tag bytea,
  expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

-- ---------------------------------------------------------------------------
-- gmail_sync_state: per-user incremental sync cursor
-- ---------------------------------------------------------------------------
create table if not exists public.gmail_sync_state (
  user_id uuid primary key references public.users(id) on delete cascade,
  last_history_id text,
  last_synced_at timestamptz,
  needs_reauth boolean not null default false,
  last_error text,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- applications: the actual tracker — one row per (user, company, role)
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company text not null,
  role text,
  status text not null default 'applied' check (status in
    ('applied', 'screening', 'interview', 'offer', 'rejected', 'ghosted')),
  source text not null default 'manual' check (source in
    ('gmail', 'manual', 'referral')),
  referrer_name text,
  referrer_contact text,
  applied_at date not null default current_date,
  last_update timestamptz not null default now(),
  notes text,
  job_link text,
  source_email_id text,
  source_thread_id text,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists applications_user_status_idx
  on public.applications (user_id, status);

create index if not exists applications_user_last_update_idx
  on public.applications (user_id, last_update desc);

create unique index if not exists applications_user_source_email_idx
  on public.applications (user_id, source_email_id)
  where source_email_id is not null;

-- ---------------------------------------------------------------------------
-- updated_at trigger helper (reused across tables)
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated on public.users;
create trigger trg_users_updated
  before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_app_config_updated on public.app_config;
create trigger trg_app_config_updated
  before update on public.app_config
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_oauth_tokens_updated on public.user_oauth_tokens;
create trigger trg_user_oauth_tokens_updated
  before update on public.user_oauth_tokens
  for each row execute function public.set_updated_at();

drop trigger if exists trg_gmail_sync_state_updated on public.gmail_sync_state;
create trigger trg_gmail_sync_state_updated
  before update on public.gmail_sync_state
  for each row execute function public.set_updated_at();

-- applications.last_update trigger (semantic field, not generic updated_at)
create or replace function public.set_application_last_update()
returns trigger
language plpgsql
as $$
begin
  new.last_update := now();
  return new;
end;
$$;

drop trigger if exists trg_applications_last_update on public.applications;
create trigger trg_applications_last_update
  before update on public.applications
  for each row execute function public.set_application_last_update();

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- Service role bypasses RLS; anon/authenticated clients restricted.
-- Server code uses service role key, so policies are a defense-in-depth layer
-- in case anon key ever touches these tables.
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.app_config enable row level security;
alter table public.user_oauth_tokens enable row level security;
alter table public.gmail_sync_state enable row level security;
alter table public.applications enable row level security;

-- No public policies created: only service_role can read/write.
-- Add per-user policies later if exposing supabase-js to the browser.
