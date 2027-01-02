-- Owner/Admin lifecycle and referral attribution.
-- Additive migration: preserves existing profiles and financial history.
do $$ begin
  create type public.account_status as enum ('ACTIVE', 'SUSPENDED', 'DELETED');
exception when duplicate_object then null; end $$;

alter table public.profiles
  add column if not exists status public.account_status not null default 'ACTIVE',
  add column if not exists referred_by_admin_id uuid references public.profiles(id),
  add column if not exists referral_code_used char(6),
  add column if not exists created_by_owner_id uuid references public.profiles(id),
  add column if not exists status_reason text,
  add column if not exists status_changed_at timestamptz;

create index if not exists profiles_role_status_idx on public.profiles(role, status, created_at desc);
create index if not exists profiles_referrer_idx on public.profiles(referred_by_admin_id, created_at desc);

do $$ begin
  alter table public.profiles add constraint profiles_referral_code_format
    check (referral_code_used is null or referral_code_used ~ '^GM[0-9]{4}$');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.referral_code_status as enum ('ACTIVE', 'DISABLED');
exception when duplicate_object then null; end $$;

create table if not exists public.admin_referral_codes (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null unique references public.profiles(id),
  code char(6) not null unique check (code ~ '^GM[0-9]{4}$'),
  status public.referral_code_status not null default 'ACTIVE',
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);
create index if not exists admin_referral_codes_status_idx
  on public.admin_referral_codes(status, created_at desc);

create table if not exists public.owner_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references public.profiles(id),
  action text not null,
  target_user_id uuid references public.profiles(id),
  before_state jsonb,
  after_state jsonb,
  reason text,
  request_id text,
  created_at timestamptz not null default now()
);
create index if not exists owner_audit_log_created_idx
  on public.owner_audit_log(created_at desc);
create index if not exists owner_audit_log_actor_idx
  on public.owner_audit_log(actor_user_id, created_at desc);

create or replace function public.prevent_owner_audit_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'owner_audit_log is append-only';
end;
$$;
drop trigger if exists owner_audit_log_immutable on public.owner_audit_log;
create trigger owner_audit_log_immutable
before update or delete on public.owner_audit_log
for each row execute function public.prevent_owner_audit_mutation();

alter table public.admin_referral_codes enable row level security;
alter table public.owner_audit_log enable row level security;
revoke all on public.admin_referral_codes from anon, authenticated;
revoke all on public.owner_audit_log from anon, authenticated;
