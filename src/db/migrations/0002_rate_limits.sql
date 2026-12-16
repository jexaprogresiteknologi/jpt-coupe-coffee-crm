-- 0002_rate_limits: hit log for sign-in rate limits (per IP and per email), shared by every web process.
-- Keys are hashed by the application (no emails or addresses stored in clear). Purged by the worker.
create table rate_limit_hits (
  org_id  uuid not null references orgs (id),
  key     text not null,
  hit_at  timestamptz not null default now()
);
create index rate_limit_hits_key on rate_limit_hits (org_id, key, hit_at);
create index rate_limit_hits_at on rate_limit_hits (hit_at);
