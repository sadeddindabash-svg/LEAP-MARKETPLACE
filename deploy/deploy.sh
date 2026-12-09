#!/usr/bin/env bash
# LEAP marketplace -- puts the latest code from GitHub live. Run as the user "leap":   bash /srv/leap/app/deploy/deploy.sh [branch]
#   1. fetches the branch (default: main) with the read-only deploy key
#   2. installs exactly the locked library versions (npm ci) and builds the storefront and the three portals
#   3. backs up the database, then runs the new migrations (stops if one fails: the old version keeps running)
#   4. restarts the API and the storefront with no downtime for the portals (static files), a few seconds for the API
set -euo pipefail
BRANCH="${1:-main}"
APP=/srv/leap/app
DOMAIN="${LEAP_DOMAIN:-leapautoparts.com}"
cd "$APP"
echo "== code: $BRANCH"
git fetch --prune origin
git checkout -q "$BRANCH"
git reset -q --hard "origin/$BRANCH"
echo "   $(git log -1 --format='%h %s (%cr)')"

echo "== API libraries"
( cd services/api && npm ci --omit=dev --no-audit --no-fund )

echo "== storefront"
# patch-go-live-domain: on launch day deploy/go-live-domain.py sets STOREFRONT_HOST=leapautoparts.com in /etc/leap/api.env; the build uses it
if [ -z "${STOREFRONT_HOST:-}" ] && [ -r /etc/leap/api.env ]; then
  STOREFRONT_HOST="$(sed -n 's/^STOREFRONT_HOST=//p' /etc/leap/api.env | tail -1 | tr -d '\r" ')"
fi
( cd apps/web-storefront && npm ci --no-audit --no-fund && NEXT_PUBLIC_API_BASE_URL="https://api.$DOMAIN" NEXT_PUBLIC_SITE_URL="https://${STOREFRONT_HOST:-beta.$DOMAIN}" npm run build )

for p in admin-dashboard supplier-portal hub-portal; do
  echo "== $p"
  # patch-api-cn: the supplier and hub portals (their users are in China) call the API at api-cn: the same server, reached directly, not through
  # Cloudflare (whose Free plan has no servers in China). The admin portal and the website keep api (through Cloudflare, fast for the Middle East).
  api_host="api.$DOMAIN"; case "$p" in supplier-portal|hub-portal) api_host="${CN_API_HOST:-api-cn.$DOMAIN}";; esac
  ( cd "apps/$p" && npm ci --no-audit --no-fund && VITE_API_BASE_URL="https://$api_host" npm run build )
done

echo "== a quick copy of the database before the migrations (kept: the last 5, in /srv/leap/predeploy)"
mkdir -p /srv/leap/predeploy && chmod 700 /srv/leap/predeploy
( set -a; [ -r /etc/leap/api.env ] && . /etc/leap/api.env; set +a; pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="/srv/leap/predeploy/before-$(date -u +%Y%m%d-%H%M%S).dump" ) || { echo "The copy failed: stopping before the migrations"; exit 1; }
ls -1t /srv/leap/predeploy/*.dump | tail -n +6 | xargs -r rm -f

echo "== migrations"
( cd services/api && bash -c 'set -a; [ -r /etc/leap/api.env ] && . /etc/leap/api.env; set +a; NODE_ENV=production node db/migrate.js' )

echo "== restart"
pm2 startOrReload deploy/ecosystem.config.js --update-env
pm2 save
sleep 3
curl -fsS "http://127.0.0.1:4000/health" >/dev/null && echo "   API is up" || { echo "   API did not answer /health: see pm2 logs leap-api"; exit 1; }
echo "== done"
