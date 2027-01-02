-- Global Gold Market initial schema. Financial execution intentionally remains disabled.
create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('OWNER', 'ADMIN', 'CUSTOMER');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.request_status as enum ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role public.app_role not null default 'CUSTOMER',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id),
  currency_code char(3) not null,
  balance numeric(24,8) not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id),
  entry_type text not null check (entry_type in ('CREDIT','DEBIT','ADJUSTMENT')),
  amount numeric(24,8) not null check (amount > 0),
  reference_type text not null,
  reference_id uuid not null,
  idempotency_key text not null unique,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table if not exists public.deposit_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
  amount numeric(24,8) not null check (amount > 0), currency_code char(3) not null,
  status public.request_status not null default 'PENDING', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
  amount numeric(24,8) not null check (amount > 0), currency_code char(3) not null,
  status public.request_status not null default 'PENDING', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.market_prices (
  id uuid primary key default gen_random_uuid(), asset_code text not null, currency_code char(3) not null,
  price numeric(24,8) not null check (price > 0), source text not null, observed_at timestamptz not null,
  is_published boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists market_prices_latest_idx on public.market_prices(asset_code, currency_code, observed_at desc);
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(), assigned_to uuid references public.profiles(id),
  title text not null, description text, status text not null default 'OPEN' check (status in ('OPEN','IN_PROGRESS','COMPLETED','CANCELLED')),
  created_by uuid references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
  title text not null, body text not null, read_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id),
  action text not null, entity_type text not null, entity_id uuid, metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_actor_created_idx on public.audit_logs(actor_id, created_at desc);

-- All exposed tables use RLS. No client-side balance mutation policies are created.
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.market_prices enable row level security;
alter table public.tasks enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists profiles_read_own on public.profiles;
create policy profiles_read_own on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists wallets_read_own on public.wallets;
create policy wallets_read_own on public.wallets for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists ledger_read_own on public.wallet_ledger;
create policy ledger_read_own on public.wallet_ledger for select to authenticated using (exists (select 1 from public.wallets w where w.id = wallet_id and w.user_id = (select auth.uid())));
drop policy if exists deposits_read_own on public.deposit_requests;
create policy deposits_read_own on public.deposit_requests for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists withdrawals_read_own on public.withdrawal_requests;
create policy withdrawals_read_own on public.withdrawal_requests for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists market_prices_read_published on public.market_prices;
create policy market_prices_read_published on public.market_prices for select to authenticated using (is_published = true);
drop policy if exists tasks_read_assigned on public.tasks;
create policy tasks_read_assigned on public.tasks for select to authenticated using (assigned_to = (select auth.uid()));
drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own on public.notifications for select to authenticated using (user_id = (select auth.uid()));
-- Audit logs are intentionally inaccessible to end-user roles; backend service role access is separately controlled.
