-- Scraper.Aznime.com · Postgres schema for Supabase
-- Run this in the SQL editor of your Supabase project, then create the storage bucket
-- (the insert at the bottom does it if you have the storage schema available).

create extension if not exists "pgcrypto";

-- Scrapers registered through the dashboard. Repository scrapers live in
-- scrapers/manifest.json and do not need a row here.
create table if not exists public.scrapers (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  version text not null,
  name text not null,
  description text,
  source_path text,
  endpoints jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scrapers_slug_version_key unique (slug, version),
  constraint scrapers_slug_shape check (slug ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  constraint scrapers_version_shape check (version ~ '^v[0-9]{1,3}$')
);

-- API keys. Only the sha256 hash is stored; the key itself is shown once.
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_hash text not null unique,
  prefix text not null,
  scopes text[] default array['read']::text[],
  rate_limit integer not null default 240,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.request_logs (
  id bigserial primary key,
  source text,
  version text,
  endpoint text,
  status integer not null default 200,
  took_ms integer not null default 0,
  cached boolean not null default false,
  key_prefix text,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.error_logs (
  id bigserial primary key,
  source text,
  version text,
  endpoint text,
  code text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit (
  id bigserial primary key,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists request_logs_created_at_idx on public.request_logs (created_at desc);
create index if not exists request_logs_source_idx on public.request_logs (source, created_at desc);
create index if not exists error_logs_created_at_idx on public.error_logs (created_at desc);
create index if not exists api_keys_hash_idx on public.api_keys (key_hash);

-- The application talks to Postgres with the service role key, so row level
-- security stays on with no policies: anon and authenticated clients get nothing.
alter table public.scrapers enable row level security;
alter table public.api_keys enable row level security;
alter table public.request_logs enable row level security;
alter table public.error_logs enable row level security;
alter table public.admin_audit enable row level security;

-- Private bucket for uploaded .mjs sources. Keep it private: the platform reads
-- it with the service role key only.
insert into storage.buckets (id, name, public)
values ('scrapers', 'scrapers', false)
on conflict (id) do nothing;

-- Optional: keep request logs from growing forever.
-- delete from public.request_logs where created_at < now() - interval '90 days';
