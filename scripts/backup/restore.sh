#!/usr/bin/env bash
# patch-security-baseline: restores (or TESTS) a backup made by backup.sh.
#   scripts/backup/restore.sh leap-20261127-033000.tar.gz.enc               -> checks it, then restores into a NEW test database
#                                                                              "leap_restore_test" and the files into <backup folder>/restore-test-files
#   RESTORE_DB_URL=postgres://.../leap scripts/backup/restore.sh <file>     -> restores into that database instead (careful: the real one!)
# Uses the same /etc/leap-backup.env and passphrase. A file not in BACKUP_DIR is fetched from RCLONE_REMOTE.
# Test a restore once a month: a backup that was never restored is not a backup.
set -euo pipefail
umask 077
CONF="${LEAP_BACKUP_CONF:-/etc/leap-backup.env}"
[ -f "$CONF" ] && set -a && . "$CONF" && set +a
: "${PASSPHRASE_FILE:?PASSPHRASE_FILE is not set}"
NAME="${1:?which backup? e.g. leap-20261127-033000.tar.gz.enc}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/leap}"
mkdir -p "$BACKUP_DIR"; WORK="$(mktemp -d "$BACKUP_DIR/.restore-XXXXXX")"; trap 'rm -rf "$WORK"' EXIT      # patch-backup-workdir: on disk
if [ ! -f "$BACKUP_DIR/$NAME" ]; then
  [ -n "${RCLONE_REMOTE:-}" ] || { echo "$NAME is not in $BACKUP_DIR and there is no RCLONE_REMOTE"; exit 1; }
  rclone copy "$RCLONE_REMOTE/$NAME" "$BACKUP_DIR/" && rclone copy "$RCLONE_REMOTE/$NAME.sha256" "$BACKUP_DIR/"
fi
( cd "$BACKUP_DIR" && sha256sum -c "$NAME.sha256" ) || { echo "CHECKSUM WRONG: the backup is damaged or was changed"; exit 1; }
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$BACKUP_DIR/$NAME" -out "$WORK/b.tar.gz" -pass "file:$PASSPHRASE_FILE"
tar -C "$WORK" -xzf "$WORK/b.tar.gz"
if [ -z "${RESTORE_DB_URL:-}" ]; then
  : "${DATABASE_URL:?DATABASE_URL is not set}"
  ADMIN_URL="${DATABASE_URL%/*}/postgres"
  psql "$ADMIN_URL" -qc "DROP DATABASE IF EXISTS leap_restore_test" -c "CREATE DATABASE leap_restore_test"
  RESTORE_DB_URL="${DATABASE_URL%/*}/leap_restore_test"
fi
pg_restore --no-owner --no-privileges --clean --if-exists --dbname="$RESTORE_DB_URL" "$WORK/database.dump"
FILES_TO="${RESTORE_FILES_TO:-$BACKUP_DIR/restore-test-files}"; mkdir -p "$FILES_TO"; tar -C "$FILES_TO" -xf "$WORK/files.tar"
echo "Restored into $RESTORE_DB_URL ; files in $FILES_TO"
psql "$RESTORE_DB_URL" -Atc "SELECT 'users: ' || count(*) FROM users UNION ALL SELECT 'orders: ' || count(*) FROM orders UNION ALL SELECT 'products: ' || count(*) FROM products"
