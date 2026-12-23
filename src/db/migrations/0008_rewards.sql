-- Rewards, reward codes and the record of benefits given (docs/crm/02-data-model.md).
create table rewards (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references orgs (id),
  name               text not null check (char_length(name) between 1 and 80),
  stamp_cost         integer not null check (stamp_cost > 0),
  -- The POS promo this reward uses when codes are entered in Runchise.
  runchise_promo_id  bigint,
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (org_id, id)
);

create table reward_codes (
  id                      uuid primary key default gen_random_uuid(),
  org_id                  uuid not null,
  member_id               uuid not null,
  reward_id               uuid not null,
  code                    text not null,
  stamp_cost              integer not null check (stamp_cost > 0),
  method                  text not null check (method in ('counter', 'runchise_promo')),
  status                  text not null check (status in
                            ('issuing', 'open', 'expiring', 'redeemed', 'expired', 'cancelled', 'failed')),
  runchise_promo_code_id  bigint,
  expires_at              timestamptz not null,
  cancel_requested_at     timestamptz,
  closed_at               timestamptz,
  redeemed_by             uuid,
  redeemed_sale_id        text,
  created_at              timestamptz not null default now(),
  foreign key (org_id, member_id) references members (org_id, id),
  foreign key (org_id, reward_id) references rewards (org_id, id),
  foreign key (org_id, redeemed_by) references admin_users (org_id, id)
);
-- One code at a time per member, and no two live codes with the same text.
create unique index reward_codes_one_live on reward_codes (org_id, member_id)
  where status in ('issuing', 'open', 'expiring');
create unique index reward_codes_live_code on reward_codes (org_id, code)
  where status in ('issuing', 'open', 'expiring');
create index reward_codes_code on reward_codes (org_id, code);

-- A benefit handed over at the counter. The unique key is what stops a monthly or birthday benefit
-- being given twice.
create table benefit_uses (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null,
  member_id      uuid not null,
  benefit_id     text not null,
  period_key     text not null,
  tier           text not null,
  benefit_text   text not null,
  admin_user_id  uuid not null,
  created_at     timestamptz not null default now(),
  foreign key (org_id, member_id) references members (org_id, id),
  foreign key (org_id, admin_user_id) references admin_users (org_id, id),
  unique (org_id, member_id, benefit_id, period_key)
);
revoke update, delete, truncate on benefit_uses from crm_app;

alter table settings add column redeem_method text not null default 'counter'
  check (redeem_method in ('counter', 'runchise_promo'));
