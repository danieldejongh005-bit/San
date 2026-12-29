create extension if not exists pgcrypto;

create table if not exists public.egfs_sessions (
  id uuid primary key default gen_random_uuid(),
  token text unique not null,
  current_step integer not null default 0,
  step_started_at timestamptz,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.egfs_keys (
  id uuid primary key default gen_random_uuid(),
  session_token text not null,
  key_hash text unique not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.egfs_sessions enable row level security;
alter table public.egfs_keys enable row level security;
