#!/usr/bin/env bash
# Starts the API with its secrets. Two ways (the first one found is used):
#   1. Infisical (the secret manager): /etc/leap/infisical.env holds INFISICAL_TOKEN (a machine identity token, read-only, env "prod")
#      and INFISICAL_PROJECT_ID; the secrets are injected at start and never written to disk.
#   2. /etc/leap/api.env (chmod 640, owner root, group leap) -- simpler, for the first weeks.
set -euo pipefail
cd /srv/leap/app/services/api
export NODE_ENV=production
if [ -r /etc/leap/infisical.env ]; then
  set -a; . /etc/leap/infisical.env; set +a
  exec infisical run --env=prod --projectId="$INFISICAL_PROJECT_ID" -- node src/index.js
fi
[ -r /etc/leap/api.env ] || { echo "No secrets: neither /etc/leap/infisical.env nor /etc/leap/api.env"; exit 1; }
set -a; . /etc/leap/api.env; set +a
exec node src/index.js
