-- Bankkoppeling (Enable Banking, alleen leestoegang). Alleen de server-side Edge Function
-- (service role) leest of schrijft deze tabellen: RLS aan, geen policies, geen grants.
create table if not exists public.bank_states (
 state text primary key check (state ~ '^eb-[0-9a-f-]{36}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 used boolean not null default false
);
create table if not exists public.bank_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 env text not null check (env in ('sandbox','production')),
 session_id text not null,
 account_uid text not null,
 psu_headers text[] not null default '{}',
 valid_until timestamptz,
 last_sync timestamptz,
 created_at timestamptz not null default now()
);
alter table public.bank_states enable row level security;
alter table public.bank_links enable row level security;
revoke all on public.bank_states, public.bank_links from public, anon, authenticated;
