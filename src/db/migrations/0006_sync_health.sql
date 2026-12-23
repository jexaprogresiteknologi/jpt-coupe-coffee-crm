-- When each worker job last ran and worked, for the status page.
create table sync_runs (
  org_id           uuid not null references orgs (id),
  job              text not null,
  last_started_at  timestamptz not null,
  last_success_at  timestamptz,
  last_error_at    timestamptz,
  last_error       text,
  primary key (org_id, job)
);
-- Who rang up the sale, for the by-cashier report. A staff name: never logged.
alter table runchise_sales add column cashier_name text;
-- The backup sync catches up from here after an outage (sales_checked_at also moves on failures).
alter table members add column sales_synced_at timestamptz;
