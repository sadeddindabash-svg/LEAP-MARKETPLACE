# Deploying the LEAP marketplace next to the live Odoo shop

The new marketplace goes live on its own subdomains first, and `www.leapautoparts.com` stays on Odoo until phase 7. Each step below says what it touches.

| Phase | What happens | Touches the live shop? |
|---|---|---|
| 1 | Server | no |
| 2 | Subdomains (new DNS records only) | no |
| 3 | Closed beta on beta. / admin. / supplier. / hub. | no |
| 4 | Payment gateway: sandbox first, then live | no |
| 5 | Copy products from Odoo | no (Odoo is only read) |
| 6 | Pilot with real orders | no |
| 7 | Switch `www` | a few minutes, and can be rolled back |
| 8 | Monitoring and backups | no |

---

## Step 0: the code on GitHub (your PC)

1. Make sure `.gitignore` in `D:\LEAP-MARKETPLACE` has these lines:
   ```
   .env
   .env.*
   !.env.example
   node_modules/
   private-uploads/
   services/api/uploads/
   *.pem
   backups/
   ```
   Also create a file `.gitattributes` with the line `*.sh text eol=lf`, so the server scripts keep Linux line endings.
2. Run `node scripts\check-secrets.js`. It must end with **"No secrets found"**.
3. Push to your **private** repository, branch `main`.
   - If git already tracked a `.env` before: run `git rm --cached services/api/.env`, commit, and **change every key that was in it**.

## Step 1: the server (Hetzner Cloud)

1. Make an SSH key on your PC (PowerShell): `ssh-keygen -t ed25519 -C "leap-server"`. Press Enter three times. The public key is `C:\Users\<you>\.ssh\id_ed25519.pub`.
2. Go to https://console.hetzner.cloud and create a **Project "LEAP"**, then **Add server** with these settings:

   | Setting | Value |
   |---|---|
   | Location | **Nuremberg** or **Falkenstein** (Germany) |
   | Image | **Ubuntu 24.04 or 26.04** |
   | Type | Cost-Optimized **CX33** / **CAX21** (4 vCPU / 8 GB) if available; otherwise **CPX22** (2 vCPU / 4 GB) for the beta, then **Rescale** before real customers |
   | Networking | IPv4 + IPv6 |
   | SSH key | paste the contents of `id_ed25519.pub` |
   | Backups | **on** (a daily copy of the whole server; extra to our own encrypted backups) |
   | Name | `leap-1` |

3. Write down the server's **IPv4 address** (for example 1.2.3.4).
4. Set it up. From `D:\LEAP-MARKETPLACE` in PowerShell:
   ```
   scp deploy\server-setup.sh root@1.2.3.4:/root/
   ssh root@1.2.3.4 "bash /root/server-setup.sh"
   ```
   It ends with **"Done"**. Password log-in is now off: only your key works, for `root` and for `leap`.

## Step 2: subdomains (Network Solutions DNS, new records only)

1. Log in to Network Solutions and open **Domain > leapautoparts.com > Manage DNS / Advanced DNS**.
2. **Add** these 5 records. Do **not** change the existing `@`, `www`, `MX`, `TXT` or `CNAME` records.

   | Type | Host | Points to | TTL |
   |---|---|---|---|
   | A | api | 1.2.3.4 | 1 hour |
   | A | beta | 1.2.3.4 | 1 hour |
   | A | admin | 1.2.3.4 | 1 hour |
   | A | supplier | 1.2.3.4 | 1 hour |
   | A | hub | 1.2.3.4 | 1 hour |

3. Wait 10 to 60 minutes, then check from your PC: `nslookup api.leapautoparts.com`. It should answer with the server's IP.

## Step 3: the code on the server

1. Log in as the shop's user: `ssh leap@1.2.3.4`
2. Make a read-only key for GitHub:
   ```
   ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "leap-1 deploy"
   cat ~/.ssh/github_deploy.pub
   ```
3. On GitHub, open the repository's **Settings > Deploy keys > Add deploy key**. Paste the key and leave "Allow write access" **off**.
4. Back on the server:
   ```
   printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n  IdentitiesOnly yes\n' >> ~/.ssh/config
   git clone git@github.com:<OWNER>/<REPO>.git /srv/leap/app
   ```

## Step 4: secrets (as root: `ssh root@1.2.3.4`)

1. Create the settings file and lock it:
   ```
   cp /srv/leap/app/deploy/api.env.example /etc/leap/api.env
   chown root:leap /etc/leap/api.env && chmod 640 /etc/leap/api.env
   cat /etc/leap/db-password            # put it into DATABASE_URL
   openssl rand -hex 48                 # run twice: once for JWT_SECRET, once for CREDENTIALS_ENCRYPTION_KEY
   nano /etc/leap/api.env
   ```
2. Fill in the database password, the two keys, and SMTP. **Leave `PAYMENTS_ONLINE=off`.**
   Never copy `RATE_LIMITS=off` or any `ALLOW_TEST_...` line from your PC's `.env`: the API refuses to start with them.
3. Later you can move to Infisical: `deploy/start-api.sh` uses it as soon as `/etc/leap/infisical.env` exists. See `docs/SECURITY-OPERATIONS.md`.

## Step 5: first deploy (as leap)

```
bash /srv/leap/app/deploy/deploy.sh main
cd /srv/leap/app && OWNER_EMAIL=you@leapautoparts.com OWNER_NAME="Your Name" node deploy/first-run.js
```

- `deploy.sh` builds everything, runs all migrations, and starts the API and the storefront. It ends with **"API is up"**.
- `first-run.js` creates **your owner account** and prints a temporary password **once**. It also secures the built-in Leap Supplier account.
- **Never run `npm run seed` on the server:** it adds demo accounts.

## Step 6: https and the beta password (as root)

1. Make the hash of the beta password:
   ```
   caddy hash-password --plaintext 'choose-a-long-beta-password'
   ```
2. Install the config and put the hash in it:
   ```
   cp /srv/leap/app/deploy/Caddyfile /etc/caddy/Caddyfile
   nano /etc/caddy/Caddyfile            # replace REPLACE_WITH_THE_HASH with the hash
   caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy
   ```

Caddy gets the https certificates by itself within a minute.

**Check:**
- https://api.leapautoparts.com/health shows ok.
- https://beta.leapautoparts.com asks for **beta** / your beta password, then the shop opens.
- https://admin.leapautoparts.com: log in with the owner account. Change the temporary password, then **turn on two-step sign-in** (have the authenticator app ready).

## Step 7: nightly encrypted backups (as root)

1. Make the backup key and save a copy off the server:
   ```
   openssl rand -base64 48 > /etc/leap-backup.key && chmod 400 /etc/leap-backup.key
   cat /etc/leap-backup.key             # copy it into your password manager NOW
   ```
2. Create `/etc/leap-backup.env` (chmod 600) with these lines:
   - `DATABASE_URL=postgres://leap_backup:<db password>@localhost:5432/leap`
   - `LEAP_DIR=/srv/leap/app`
   - `PASSPHRASE_FILE=/etc/leap-backup.key`
   - `RCLONE_REMOTE=`
   - `KEEP_DAYS=30`
3. Test it once: `bash /srv/leap/app/scripts/backup/backup.sh`
4. Schedule it: run `crontab -e` and add
   ```
   30 3 * * * bash /srv/leap/app/scripts/backup/backup.sh >> /var/log/leap-backup.log 2>&1
   ```
5. Off-site copy: create a Cloudflare R2 or Backblaze B2 bucket, run `rclone config` (name it `r2`), and set `RCLONE_REMOTE=r2:leap-backups`.

## Updating later

On your PC: commit and push to `main`. On the server, as leap: `bash /srv/leap/app/deploy/deploy.sh main`.

If something breaks: `pm2 logs leap-api` and `pm2 logs leap-storefront`.

To roll back the code:
```
cd /srv/leap/app && git log --oneline -5
bash deploy/deploy.sh <previous branch or tag>
```

A copy of the database from before each deploy is in `/srv/leap/predeploy`.
