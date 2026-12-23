-- A fingerprint of what was last sent to the member's Runchise customer, so only changes are sent.
alter table members add column runchise_synced_hash text;
