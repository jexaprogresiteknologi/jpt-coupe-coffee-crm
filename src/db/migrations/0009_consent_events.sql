-- Every consent given or withdrawn, with the wording version (docs/crm/07-privacy.md). Append-only.
create table consent_events (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null,
  member_id      uuid not null,
  kind           text not null check (kind in ('terms', 'marketing_email', 'marketing_wa')),
  granted        boolean not null,
  version        text,
  source         text not null check (source in ('join', 'profile')),
  created_at     timestamptz not null default now(),
  foreign key (org_id, member_id) references members (org_id, id)
);
create index consent_events_member on consent_events (org_id, member_id, created_at);
revoke update, delete, truncate on consent_events from crm_app;
