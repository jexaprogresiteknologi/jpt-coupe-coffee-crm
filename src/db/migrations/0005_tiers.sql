-- Levels: the owner's thresholds and benefits (null until edited: the placeholders in code apply).
alter table settings add column tiers jsonb;
-- Refunded rupiah per sale, so spend can be counted net of refunds.
alter table runchise_sales add column total_refund bigint not null default 0;
create index runchise_sales_spend on runchise_sales (member_id, sales_time) where status = 'ok';
