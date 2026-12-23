-- The level each member was last seen at, so a change can be announced once.
create table member_levels (
  org_id      uuid not null,
  member_id   uuid not null,
  tier        text not null check (tier in ('bronze', 'silver', 'gold', 'platinum')),
  changed_at  timestamptz not null default now(),
  primary key (org_id, member_id),
  foreign key (org_id, member_id) references members (org_id, id)
);
