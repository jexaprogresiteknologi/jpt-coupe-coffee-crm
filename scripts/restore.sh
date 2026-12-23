#!/usr/bin/env bash
# Restores an encrypted backup into an EMPTY database that it creates.
#   restore.sh <file.dump.enc> <new database name>
# Needs PGHOST, PGUSER, PGPASSWORD and BACKUP_PASSPHRASE. It refuses a database that already exists,
# so it can never overwrite the live one.
set -euo pipefail

file="${1:?usage: restore.sh <file.dump.enc> <new database name>}"
target="${2:?usage: restore.sh <file.dump.enc> <new database name>}"
[[ "$target" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "restore: use lower-case letters, digits and _ in the name" >&2; exit 1; }

decrypt() {
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$file"
}
# Checked before anything is created: a database dump starts with "PGDMP".
if [ "$(decrypt 2>/dev/null | head -c 5)" != "PGDMP" ]; then
  echo "restore: wrong passphrase, or not a backup file" >&2
  exit 1
fi

# The application's role must exist before its permissions can be restored.
psql -d postgres -v ON_ERROR_STOP=1 -qc "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'crm_app') then create role crm_app login; end if;
end \$\$"
createdb "$target"
decrypt | pg_restore --exit-on-error -d "$target"
echo "restore: done, into database $target"
