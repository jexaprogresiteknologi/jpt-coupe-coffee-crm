-- When the backup sync (by member) last read this member's sales, so members take turns.
alter table members add column sales_checked_at timestamptz;
