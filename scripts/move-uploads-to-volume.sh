#!/usr/bin/env bash
# patch-photos-volume: moves the API's photo folders (services/api/uploads and private-uploads) to the Hetzner volume, and attaches them back at the
# SAME paths (a bind mount), so the API, Caddy and the nightly backup see ordinary folders and nothing else changes.
#   Run as root on the server.   Dry run (changes nothing):  bash move-uploads-to-volume.sh /mnt/HC_Volume_...
#                                 Do it:                     bash move-uploads-to-volume.sh /mnt/HC_Volume_... --go
# The API stops only for the final copy (seconds). The old folders are KEPT on the main disk as *.before-volume-DATE until you delete them.
set -euo pipefail
VOL="${1:-}"; GO="${2:-}"
API_DIR=/srv/leap/app/services/api
FOLDERS="uploads private-uploads"
STAMP="$(date +%Y%m%d-%H%M)"
die() { echo "STOPPED: $*"; exit 1; }
step() { echo "== $*"; }

[ "$(id -u)" = 0 ] || die "run this as root"
[ -n "$VOL" ] || die "give the volume folder, e.g. /mnt/HC_Volume_107798741"
mountpoint -q "$VOL" || die "$VOL is not a mounted volume"
[ "$(df --output=target "$API_DIR" | tail -1)" != "$VOL" ] || die "the API folder is already on the volume"
command -v rsync >/dev/null || die "rsync is missing: apt-get install -y rsync"
grep -q "$VOL" /etc/fstab || die "$VOL is not in /etc/fstab (create the volume with Automatic mounting)"
if git -C /srv/leap/app ls-files --error-unmatch services/api/uploads >/dev/null 2>&1; then die "the photos are tracked by git: tell Claude"; fi

NEED=0
for f in $FOLDERS; do
  [ -d "$API_DIR/$f" ] || die "$API_DIR/$f not found"
  if mountpoint -q "$API_DIR/$f"; then die "$API_DIR/$f is already a mount: already moved?"; fi
  NEED=$(( NEED + $(du -sk "$API_DIR/$f" | cut -f1) ))
done
FREE=$(df --output=avail -k "$VOL" | tail -1)
[ "$FREE" -gt $(( NEED * 2 )) ] || die "not enough room on the volume"
OWNER="$(stat -c %U:%G "$API_DIR/uploads")"
step "plan"
echo "  copy $((NEED / 1024)) MB of photos to $VOL/leap (owner $OWNER), stop the API for the final copy, attach the folders back at the same paths,"
echo "  start the API and check a photo is served. The old folders stay on the main disk as <folder>.before-volume-$STAMP"
if [ "$GO" != "--go" ]; then echo "== dry run only: nothing was changed. Add --go to do it."; exit 0; fi

step "1/6 copy while the API runs"
for f in $FOLDERS; do mkdir -p "$VOL/leap/$f"; rsync -aHAX "$API_DIR/$f/" "$VOL/leap/$f/"; done
chown "$OWNER" "$VOL/leap" "$VOL/leap/uploads" "$VOL/leap/private-uploads"

step "2/6 stop the API (a few seconds)"
su - leap -c "pm2 stop leap-api" >/dev/null
restart() { su - leap -c "pm2 start leap-api" >/dev/null || true; }
trap 'echo "something failed: starting the API again"; restart' ERR

step "3/6 final copy"
for f in $FOLDERS; do rsync -aHAX --delete "$API_DIR/$f/" "$VOL/leap/$f/"; done

step "4/6 attach the volume folders at the same paths"
for f in $FOLDERS; do
  mv "$API_DIR/$f" "$API_DIR/$f.before-volume-$STAMP"
  mkdir "$API_DIR/$f"; chown "$OWNER" "$API_DIR/$f"
  LINE="$VOL/leap/$f $API_DIR/$f none bind,nofail,x-systemd.requires-mounts-for=$VOL 0 0"
  grep -qF "$API_DIR/$f none bind" /etc/fstab || echo "$LINE" >> /etc/fstab
  mount "$API_DIR/$f"
  mountpoint -q "$API_DIR/$f" || die "could not attach $f"
  A=$(find "$API_DIR/$f.before-volume-$STAMP" -type f | wc -l); B=$(find "$API_DIR/$f" -type f | wc -l)
  [ "$A" = "$B" ] || die "$f: $A files before, $B after"
  echo "  $f: $B files, now on the volume"
done
systemctl daemon-reload 2>/dev/null || true

step "5/6 start the API"
trap - ERR
restart
sleep 4

step "6/6 check"
SAMPLE="$(cd "$API_DIR/uploads" && find . -maxdepth 1 -type f \( -name '*.webp' -o -name '*.jpg' -o -name '*.png' \) | head -1 | sed 's|^\./||')"
if [ -n "$SAMPLE" ]; then
  CODE="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:4000/uploads/$SAMPLE")"
  [ "$CODE" = 200 ] && echo "  OK a photo is served from the volume" || echo "  CHECK the test photo answered $CODE"
fi
curl -s -m 5 http://127.0.0.1:4000/health >/dev/null && echo "  OK the API answers" || echo "  CHECK the API does not answer yet: pm2 logs leap-api"
df -h "$VOL" | tail -1 | awk '{print "  volume: "$3" used, "$4" free"}'
echo "== done. Check the shop and the portals show photos, then delete the old copies:"
for f in $FOLDERS; do echo "   rm -rf $API_DIR/$f.before-volume-$STAMP"; done
