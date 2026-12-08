#!/usr/bin/env bash
# patch-security-baseline: an ENCRYPTED backup of LEAP, kept on this server and copied off it. For the live Linux server.
#   - the database (pg_dump), and the uploaded files: services/api/uploads and services/api/private-uploads (licenses, delivery proofs)
#   - encrypted with AES-256 (openssl, key stretched with PBKDF2, 200,000 rounds) using a passphrase kept in a file only root can read;
#     without that passphrase a copy of the backup is useless -- keep the passphrase ALSO somewhere safe off the server (a password manager)
#   - copied to another place with rclone (Cloudflare R2, Backblaze B2, AWS S3, Google Drive...), and old ones removed after KEEP_DAYS
#   - a SHA-256 checksum next to each backup, checked by restore.sh
# Settings in /etc/leap-backup.env (chmod 600), for example:
#   DATABASE_URL=postgres://leap_backup:...@localhost:5432/leap     (a user that can read the database)
#   LEAP_DIR=/srv/leap                                              (the project folder)
#   BACKUP_DIR=/var/backups/leap                                    (local copies)
#   PASSPHRASE_FILE=/etc/leap-backup.key                            (chmod 400; make it with: openssl rand -base64 48 > /etc/leap-backup.key)
#   RCLONE_REMOTE=r2:leap-backups                                   (empty = no off-site copy; set it up with: rclone config)
#   KEEP_DAYS=30
# Run every night at 03:30 (crontab -e, as root):   30 3 * * * /srv/leap/scripts/backup/backup.sh >> /var/log/leap-backup.log 2>&1
set -euo pipefail
umask 077
CONF="${LEAP_BACKUP_CONF:-/etc/leap-backup.env}"
[ -f "$CONF" ] && set -a && . "$CONF" && set +a
: "${DATABASE_URL:?DATABASE_URL is not set (see the top of this file)}"
: "${PASSPHRASE_FILE:?PASSPHRASE_FILE is not set}"
LEAP_DIR="${LEAP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/leap}"
KEEP_DAYS="${KEEP_DAYS:-30}"
[ -r "$PASSPHRASE_FILE" ] || { echo "The passphrase file $PASSPHRASE_FILE cannot be read"; exit 1; }
for tool in pg_dump openssl tar sha256sum; do command -v "$tool" >/dev/null || { echo "$tool is not installed"; exit 1; }; done

STAMP="$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
WORK="$(mktemp -d "$BACKUP_DIR/.work-XXXXXX")"      # patch-backup-workdir: on disk; /tmp can be a small memory disk
trap 'rm -rf "$WORK"' EXIT

echo "[$(date -u +%FT%TZ)] backup $STAMP: database"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$WORK/database.dump"
echo "[$(date -u +%FT%TZ)] backup $STAMP: files"
tar -C "$LEAP_DIR/services/api" -cf "$WORK/files.tar" $( [ -d "$LEAP_DIR/services/api/uploads" ] && echo uploads ) $( [ -d "$LEAP_DIR/services/api/private-uploads" ] && echo private-uploads ) 2>/dev/null || tar -cf "$WORK/files.tar" --files-from /dev/null
tar -C "$WORK" -czf "$WORK/leap-$STAMP.tar.gz" database.dump files.tar

OUT="$BACKUP_DIR/leap-$STAMP.tar.gz.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$WORK/leap-$STAMP.tar.gz" -out "$OUT" -pass "file:$PASSPHRASE_FILE"
( cd "$BACKUP_DIR" && sha256sum "leap-$STAMP.tar.gz.enc" > "leap-$STAMP.tar.gz.enc.sha256" )
echo "[$(date -u +%FT%TZ)] backup $STAMP: $(du -h "$OUT" | cut -f1) encrypted -> $OUT"

if [ -n "${RCLONE_REMOTE:-}" ]; then
  command -v rclone >/dev/null || { echo "rclone is not installed, the off-site copy was NOT made"; exit 1; }
  # patch-backup-offsite-check: a failed copy used to be followed by "copied to ..." and "done", so the log looked fine every night
  if ! { rclone copy "$OUT" "$RCLONE_REMOTE/" && rclone copy "$OUT.sha256" "$RCLONE_REMOTE/"; }; then
    echo "[$(date -u +%FT%TZ)] backup $STAMP: OFF-SITE COPY FAILED, the backup is only on this server (see the error above)"
    exit 1
  fi
  rclone delete --min-age "${KEEP_DAYS}d" "$RCLONE_REMOTE/" --include "leap-*.tar.gz.enc*" || true
  echo "[$(date -u +%FT%TZ)] backup $STAMP: copied to $RCLONE_REMOTE"
else
  echo "WARNING: RCLONE_REMOTE is empty: the backup is only on this server. Set an off-site copy."
fi
find "$BACKUP_DIR" -name 'leap-*.tar.gz.enc*' -mtime "+$KEEP_DAYS" -delete
echo "[$(date -u +%FT%TZ)] backup $STAMP: done"
