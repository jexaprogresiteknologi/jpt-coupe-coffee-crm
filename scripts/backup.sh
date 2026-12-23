#!/usr/bin/env bash
# One encrypted database backup, or one a day with "loop".
# Needs PGHOST, PGUSER, PGPASSWORD, PGDATABASE and BACKUP_PASSPHRASE. Writes to BACKUP_DIR (/backups).
set -euo pipefail

dir="${BACKUP_DIR:-/backups}"
keep_days="${BACKUP_KEEP_DAYS:-14}"

backup() {
  if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
    echo "backup: BACKUP_PASSPHRASE is not set, nothing was backed up" >&2
    return 1
  fi
  mkdir -p "$dir"
  local file
  file="$dir/crm-$(date -u +%Y%m%d-%H%M%S).dump.enc"
  # Written under another name first, so a half-written file never looks like a backup.
  pg_dump --format=custom |
    openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE > "$file.part"
  mv "$file.part" "$file"
  chmod 600 "$file"
  touch "$dir/.last-success"
  find "$dir" -name 'crm-*.dump.enc' -mtime +"$keep_days" -delete
  echo "backup: wrote $(basename "$file")"
}

if [ "${1:-}" = "loop" ]; then
  while true; do
    if backup; then sleep 86400; else sleep 3600; fi
  done
else
  backup
fi
