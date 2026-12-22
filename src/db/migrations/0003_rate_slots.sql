-- Next free moment for an outside API call, so web and worker share one request budget.
create table rate_slots (
  org_id   uuid not null references orgs (id),
  key      text not null,
  next_at  timestamptz not null,
  primary key (org_id, key)
);
