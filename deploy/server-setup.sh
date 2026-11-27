#!/usr/bin/env bash
# LEAP marketplace -- one-time setup of a NEW Ubuntu 24.04 or 26.04 server (run as root, once).   bash server-setup.sh
# Before running: in the provider's panel, create the server WITH your SSH key (no password log-in).
# What it does (each step is safe to run again):
#   1. a user "leap" that runs the shop (your SSH key copied to it); password log-in over SSH switched OFF (keys only, also for root)
#   2. firewall: only SSH (22), http (80) and https (443) open; fail2ban blocks addresses that guess SSH passwords
#   3. security updates installed automatically every day; 2 GB swap (helps the builds); time zone UTC
#   4. Node.js 22 LTS + pm2, PostgreSQL 16 (only reachable from this server), Caddy (https certificates by itself), rclone, git
#   5. the database "leap" with its own user and a random password (saved in /etc/leap/db-password, root only)
#   6. folders: /srv/leap (the code), /etc/leap (settings, root and leap only), /var/backups/leap
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
log() { echo -e "\n=== $* ==="; }

log "1. packages and automatic security updates"
apt-get update -y
apt-get upgrade -y
apt-get install -y curl git ufw fail2ban unattended-upgrades ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https rclone jq build-essential
dpkg-reconfigure -f noninteractive unattended-upgrades
timedatectl set-timezone UTC

log "2. the user 'leap'"
id leap >/dev/null 2>&1 || adduser --disabled-password --gecos "" leap
mkdir -p /home/leap/.ssh
if [ -f /root/.ssh/authorized_keys ]; then cp /root/.ssh/authorized_keys /home/leap/.ssh/authorized_keys; fi
chown -R leap:leap /home/leap/.ssh; chmod 700 /home/leap/.ssh; chmod 600 /home/leap/.ssh/authorized_keys 2>/dev/null || true
echo "leap ALL=(root) NOPASSWD: /usr/bin/systemctl reload caddy, /usr/bin/systemctl restart caddy" > /etc/sudoers.d/leap && chmod 440 /etc/sudoers.d/leap

log "3. SSH: keys only, no root"
[ -s /home/leap/.ssh/authorized_keys ] || { echo "No SSH key found for root: add one first, or you would be locked out"; exit 1; }
cat > /etc/ssh/sshd_config.d/90-leap.conf <<'EOF'
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
EOF
systemctl reload ssh || systemctl reload sshd

log "4. firewall and fail2ban"
ufw default deny incoming; ufw default allow outgoing
ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp
ufw --force enable
systemctl enable --now fail2ban

log "5. swap (2 GB)"
if ! swapon --show | grep -q /swapfile; then fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi

log "6. Node.js 22 LTS and pm2"
if ! command -v node >/dev/null || ! node -v | grep -q '^v22'; then curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs; fi
npm install -g pm2@latest
env PATH=$PATH:/usr/bin pm2 startup systemd -u leap --hp /home/leap >/dev/null

log "7. PostgreSQL (local only)"
apt-get install -y postgresql postgresql-contrib
mkdir -p /etc/leap && chmod 750 /etc/leap && chown root:leap /etc/leap
if [ ! -f /etc/leap/db-password ]; then openssl rand -hex 24 > /etc/leap/db-password; chmod 640 /etc/leap/db-password; chown root:leap /etc/leap/db-password; fi
DBPW="$(cat /etc/leap/db-password)"
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='leap'" | grep -q 1 || sudo -u postgres psql -c "CREATE ROLE leap LOGIN PASSWORD '$DBPW'"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='leap'" | grep -q 1 || sudo -u postgres psql -c "CREATE DATABASE leap OWNER leap"
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='leap_backup'" | grep -q 1 || sudo -u postgres psql -c "CREATE ROLE leap_backup LOGIN PASSWORD '$DBPW' IN ROLE pg_read_all_data"
PGCONF="$(ls -d /etc/postgresql/*/main | sort -V | tail -1)/postgresql.conf"   # patch-server-setup-pg: 16 on Ubuntu 24.04, 18 on 26.04
grep -q "^listen_addresses = 'localhost'" "$PGCONF" || echo "listen_addresses = 'localhost'" >> "$PGCONF"
systemctl restart postgresql

log "8. Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

log "9. folders"
mkdir -p /srv/leap /var/backups/leap /var/log/leap
chown -R leap:leap /srv/leap /var/log/leap
chmod 700 /var/backups/leap

log "Done"
echo "Database: postgres://leap:<password in /etc/leap/db-password>@localhost:5432/leap"
echo "Next: log in again as  ssh leap@<server ip>  and follow deploy/README-DEPLOY.md step 3 (the code)."
