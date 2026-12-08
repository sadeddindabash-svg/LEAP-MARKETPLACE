#!/usr/bin/env bash
# patch-launch-guards: a READ-ONLY check of the live server. It changes nothing and prints no password, key or secret: for secret settings it only
# says "set" or "missing". Run on the server:  bash /srv/leap/app/scripts/server-check.sh
set -u
say() { printf '%s\n' "$*"; }
ok() { printf '  OK    %s\n' "$*"; }
bad() { printf '  CHECK %s\n' "$*"; }

say "== Server"
say "  $(nproc) CPU, memory: $(free -h | awk '/Mem:/{print $2" total, "$7" free"}')"
for d in / /srv /var; do [ -d "$d" ] && df -h "$d" | awk -v d="$d" 'NR==2{u=$5+0; printf "  %-5s disk %s used of %s (%s)%s\n", d, $3, $2, $5, (u>=85?"  <- nearly full":"")}'; done
command -v node >/dev/null && say "  Node $(node -v)" || bad "node not found"

say "== The running API (PM2)"
if command -v pm2 >/dev/null; then
  pm2 jlist 2>/dev/null | node -e '
    let s = ""; process.stdin.on("data", (c) => (s += c)).on("end", () => {
      let list = []; try { list = JSON.parse(s.slice(s.indexOf("["))); } catch (_) { console.log("  CHECK could not read pm2"); return; }
      if (!list.length) { console.log("  CHECK no process in PM2"); return; }
      const api = list.filter((p) => /api/i.test(p.name) || /services\/api/.test((p.pm2_env || {}).pm_cwd || ""));
      for (const p of list) { const e = p.pm2_env || {}; console.log(`  ${p.name}: ${e.status}, mode ${e.exec_mode}, restarts ${e.restart_time}, memory ${Math.round(((p.monit || {}).memory || 0) / 1048576)} MB`); }
      if (api.length > 1 || api.some((p) => (p.pm2_env || {}).exec_mode === "cluster_mode")) console.log("  CHECK the API runs as more than one process: scheduled jobs and limits run in each. Tell Claude.");
      const env = (api[0] || list[0]).pm2_env || {};
      // the settings file the API is started with, when this user may read it (used only for settings PM2 does not show)
      const file = {}; try { for (const line of require("fs").readFileSync("/etc/leap/api.env", "utf8").split(/\r?\n/)) { const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)=(.*)$/); if (m) file[m[1]] = m[2].trim().replace(/^(["\x27])(.*)\1$/, "$2"); } } catch (_) {}
      const v = (k) => (env[k] !== undefined ? String(env[k]) : (env.env && env.env[k] !== undefined ? String(env.env[k]) : file[k]));
      const show = (k, good) => { const x = v(k); const g = good(x); console.log(`  ${g ? "OK   " : "CHECK"} ${k} = ${x === undefined ? "(not set)" : x}`); };
      show("NODE_ENV", (x) => x === "production");
      show("TRUST_PROXY", (x) => !!x && x !== "false");
      show("CORS_ORIGINS", (x) => !!x);
      show("PAYMENTS_ONLINE", (x) => x === undefined || x === "off" || x === "false");
      for (const k of ["ALLOW_TEST_MANUAL_DELIVERY", "ALLOW_TEST_SHORTCUTS"]) { const x = v(k); console.log(`  ${x && x !== "false" && x !== "off" ? "CHECK" : "OK   "} ${k} ${x ? "= " + x + "  <- must not be set on the live server" : "not set"}`); }
      for (const [k, badv] of [["RATE_LIMITS", "off"], ["REQUIRE_MFA_ROLES", "off"]]) { const x = v(k); console.log(`  ${x === badv ? "CHECK" : "OK   "} ${k} ${x === undefined ? "not set (default)" : "= " + x}`); }
      for (const k of ["JWT_SECRET", "DATABASE_URL", "CREDENTIALS_ENCRYPTION_KEY", "S3_ACCESS_KEY_ID", "SMTP_HOST"]) {
        const x = v(k); const dev = x && /dev-only-insecure/.test(x);
        console.log(`  ${!x || dev ? "CHECK" : "OK   "} ${k} ${!x ? "missing" : dev ? "is the DEVELOPMENT value" : "set"}`);
      }
    });'
else bad "pm2 not found for this user"; fi

say "== API health"
H="$(curl -s -m 5 http://127.0.0.1:4000/health || true)"
if [ -n "$H" ]; then printf '%s' "$H" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const h=JSON.parse(s);const p=h.pendingMigrations||[];console.log(p.length?"  CHECK migrations not run yet: "+p.join(", "):"  OK    database up to date");}catch(_){console.log("  answer: "+s.slice(0,120));}})'; else bad "the API did not answer on port 4000"; fi

say "== Web server"
if command -v systemctl >/dev/null; then systemctl is-active --quiet caddy && ok "Caddy running" || bad "Caddy is not running"; fi

say "== Backups"
if ls /var/backups/leap/leap-*.tar.gz.enc >/dev/null 2>&1; then
  NEWEST="$(ls -1t /var/backups/leap/leap-*.tar.gz.enc | head -1)"
  AGE=$(( ( $(date +%s) - $(stat -c %Y "$NEWEST") ) / 3600 ))
  [ "$AGE" -le 30 ] && ok "newest backup $(basename "$NEWEST"), ${AGE} h old" || bad "newest backup is ${AGE} h old: the nightly backup may not be running"
else say "  (this user cannot see /var/backups/leap: run   sudo ls -lt /var/backups/leap | head -3   as root once)"; fi
say "== done (nothing was changed)"
