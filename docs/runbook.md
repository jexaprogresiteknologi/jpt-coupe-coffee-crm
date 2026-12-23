# Runbook

## Is it working?

- `https://<site>/api/health` answers 200, or 503 with the part that is wrong:
  `database`, `worker` (no sign of life for 5 minutes), `sync` (`stale`: no sales read for 10 minutes).
- **Set up an external uptime monitor on that address.** It is the only thing that notices a server
  that is completely down.
- With `ALERT_EMAIL` set, the worker mails when sales stop arriving, sign-in emails fail or no backup
  was written for 26 hours. The same fault is mailed at most every 6 hours.
- `docker compose ps` shows the web and worker containers' health.

## Backups

The `backup` service writes `crm-<date>-<time>.dump.enc` into `BACKUP_DIR` (default `./backups`) once a
day and keeps 14 days. It needs `BACKUP_PASSPHRASE` in `.env`.

- **Store the passphrase outside the server.** Without it a backup cannot be opened.
- **Copy the folder off the server.** This is not set up: choose a destination and add a daily
  `rclone copy` or `rsync` of `BACKUP_DIR` to the server's cron.
- Back up now: `docker compose run --rm backup bash /scripts/backup.sh`

## Restore

The script only restores into a **new** database, so it cannot overwrite the live one.

```bash
docker compose stop web worker
docker compose run --rm backup bash /scripts/restore.sh /backups/<file>.dump.enc crm_restored
# Check it, then swap the names:
docker compose exec db psql -U crm_owner -d postgres -c "alter database crm rename to crm_broken"
docker compose exec db psql -U crm_owner -d postgres -c "alter database crm_restored rename to crm"
docker compose up -d        # migrate sets the crm_app password again
```

On a new server, start only the database first (`docker compose up -d db`), then run the same steps.

## Restore drill

| Date | Where | Result |
|---|---|---|
| 2026-12-23 | Development database (PostgreSQL 18 in Docker) | Backup and restore with both scripts: the same number of members, ledger rows (and sum), sales, audit rows and migrations; ledger still refuses deletes; the app role still cannot update it; a wrong passphrase creates nothing |
| 2026-12-23 | The production compose stack on a test machine | The restore steps above, as written: the site and worker came back healthy on the restored database |

Not yet done on the production server.
