-- 0001_init: tables for phases 1 and 2 (see docs/crm/02-data-model.md).
-- Rewards tables come with task R-01.
-- Run by src/db/migrate.ts as the owner role. The app role `crm_app` is created by the runner first.

create extension if not exists citext;

-- Organisations. One in v1; the column on every table keeps the engine reusable (D8).
create table orgs (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  name           text not null,
  next_member_no integer not null default 1,
  created_at     timestamptz not null default now()
);

create table settings (
  org_id                 uuid primary key references orgs (id),
  timezone               text not null default 'Asia/Makassar',
  runchise_location_id   bigint,
  -- Owner decisions (O1, O4) are not defaulted here: null until the owner decides.
  earn_rule              jsonb,
  daily_stamp_cap        integer check (daily_stamp_cap is null or daily_stamp_cap > 0),
  stamp_expiry_policy    jsonb,
  code_lifetime_seconds  integer not null default 900 check (code_lifetime_seconds > 0),
  staff_adjust_limit     integer not null default 5 check (staff_adjust_limit >= 0),
  updated_at             timestamptz not null default now()
);

create table members (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references orgs (id),
  name                  text check (char_length(name) <= 80),
  email                 citext,
  phone_e164            text,
  phone_verified_at     timestamptz,
  birth_month           smallint check (birth_month between 1 and 12),
  birth_day             smallint check (birth_day between 1 and 31),
  runchise_customer_id  bigint,
  member_no             integer not null,
  marketing_email_ok    boolean not null default false,
  marketing_wa_ok       boolean not null default false,
  consent_version       text,
  status                text not null default 'active' check (status in ('active', 'blocked', 'deleted')),
  created_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  unique (org_id, id),
  unique (org_id, member_no),
  -- A deleted member keeps the row (the ledger still balances) but loses personal data.
  check (status = 'deleted' or (name is not null and email is not null and phone_e164 is not null)),
  check (status <> 'deleted' or (name is null and email is null and phone_e164 is null
                                 and birth_month is null and birth_day is null))
);
create unique index members_email_key on members (org_id, email) where status <> 'deleted';
create unique index members_phone_key on members (org_id, phone_e164) where status <> 'deleted';
create unique index members_runchise_key on members (org_id, runchise_customer_id)
  where runchise_customer_id is not null;

-- Per-org member numbers, assigned by the database so two inserts cannot get the same one.
create function assign_member_no() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update orgs set next_member_no = next_member_no + 1
    where id = new.org_id
    returning next_member_no - 1 into new.member_no;
  return new;
end $$;
create trigger members_assign_no before insert on members
  for each row when (new.member_no is null) execute function assign_member_no();
-- member_no is NOT NULL, but the trigger fills it before the constraint is checked.

create table login_codes (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs (id),
  email       citext not null,
  code_hash   text not null,
  purpose     text not null check (purpose in ('member', 'admin', 'phone')),
  expires_at  timestamptz not null,
  attempts    integer not null default 0,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index login_codes_lookup on login_codes (org_id, email, purpose, created_at desc);
create index login_codes_created on login_codes (created_at);

create table sessions (
  id_hash       text primary key,
  org_id        uuid not null references orgs (id),
  subject_type  text not null check (subject_type in ('member', 'admin')),
  subject_id    uuid not null,
  expires_at    timestamptz not null,
  last_seen_at  timestamptz not null default now(),
  user_agent    text,
  created_at    timestamptz not null default now()
);
create index sessions_subject on sessions (subject_type, subject_id);
create index sessions_expires on sessions (expires_at);

create table admin_users (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references orgs (id),
  email       citext not null,
  name        text not null,
  role        text not null check (role in ('owner', 'staff')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (org_id, email),
  unique (org_id, id)
);

-- The stamp ledger. Append-only: the app role has INSERT and SELECT only (below), and a trigger
-- refuses UPDATE, DELETE and TRUNCATE for every role, including the owner.
create table stamp_ledger (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null,
  member_id   uuid not null,
  kind        text not null check (kind in
                ('earn', 'reverse', 'hold', 'release', 'redeem', 'adjust', 'expire', 'opening')),
  delta       integer not null,
  source      text not null check (source in ('runchise_sale', 'reward_code', 'admin', 'system')),
  source_ref  text not null check (source_ref <> ''),
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  foreign key (org_id, member_id) references members (org_id, id),
  -- Idempotency lives here: a repeated sync, retry or double click inserts nothing.
  unique (org_id, source, source_ref, kind, member_id),
  -- The sign of delta follows from the kind.
  check (
    (kind in ('earn', 'release', 'opening') and delta > 0)
    or (kind in ('reverse', 'hold', 'expire') and delta < 0)
    or (kind = 'redeem' and delta = 0)
    or (kind = 'adjust' and delta <> 0)
  )
);
create index stamp_ledger_member on stamp_ledger (org_id, member_id, created_at);

create function forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;
create trigger stamp_ledger_append_only before update or delete on stamp_ledger
  for each row execute function forbid_mutation();
create trigger stamp_ledger_no_truncate before truncate on stamp_ledger
  for each statement execute function forbid_mutation();

-- Sales read from Runchise. Sale ids are text until the spike (S-01, S-02) confirms their type.
create table runchise_sales (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references orgs (id),
  runchise_sale_id      text not null,
  sales_no              text,
  receipt_no            text,
  status                text not null,
  runchise_customer_id  bigint,
  member_id             uuid references members (id),
  sales_time            timestamptz,
  total_sales           bigint,
  stamps_earned         integer not null default 0,
  applied_promo_codes   jsonb not null default '[]'::jsonb,
  raw                   jsonb,
  first_seen_at         timestamptz not null default now(),
  last_checked_at       timestamptz not null default now(),
  unique (org_id, runchise_sale_id)
);
create index runchise_sales_member on runchise_sales (member_id);
create index runchise_sales_time on runchise_sales (org_id, sales_time);

create table sync_cursors (
  org_id      uuid not null references orgs (id),
  name        text not null,
  last_id     text,
  updated_at  timestamptz not null default now(),
  primary key (org_id, name)
);

create table sync_problems (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references orgs (id),
  kind         text not null,
  ref          text not null,
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  resolved_by  uuid,
  note         text
);
create index sync_problems_open on sync_problems (org_id, created_at) where resolved_at is null;

create table messages (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references orgs (id),
  member_id    uuid not null references members (id),
  channel      text not null check (channel in ('email', 'whatsapp')),
  template     text not null,
  dedupe_key   text not null,
  payload      jsonb not null default '{}'::jsonb,
  status       text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'cancelled')),
  attempts     integer not null default 0,
  provider_id  text,
  error        text,
  send_after   timestamptz not null default now(),
  sent_at      timestamptz,
  created_at   timestamptz not null default now(),
  -- The same message for the same cause is never queued twice.
  unique (member_id, template, dedupe_key)
);
create index messages_due on messages (send_after) where status = 'queued';

-- Every admin action. Append-only like the ledger.
create table audit_log (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references orgs (id),
  admin_user_id  uuid not null,
  action         text not null,
  target_type    text,
  target_id      text,
  before         jsonb,
  after          jsonb,
  created_at     timestamptz not null default now(),
  foreign key (org_id, admin_user_id) references admin_users (org_id, id)
);
create index audit_log_created on audit_log (org_id, created_at desc);
create trigger audit_log_append_only before update or delete on audit_log
  for each row execute function forbid_mutation();
create trigger audit_log_no_truncate before truncate on audit_log
  for each statement execute function forbid_mutation();

-- Privileges for the app role (web and worker connect as crm_app).
grant usage on schema public to crm_app;
grant select, insert, update, delete on all tables in schema public to crm_app;
alter default privileges in schema public grant select, insert, update, delete on tables to crm_app;

revoke update, delete, truncate on stamp_ledger from crm_app;
revoke update, delete, truncate on audit_log from crm_app;
-- Organisations are created by setup commands and never edited by the app. member_no counters are
-- advanced by assign_member_no(), which runs as the owner.
revoke update, delete, truncate on orgs from crm_app;
revoke all on schema_migrations from crm_app;
