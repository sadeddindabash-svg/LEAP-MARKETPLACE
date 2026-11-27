# LEAP security operations

How LEAP's secrets, sign-ins, logs and backups are run. Added by patch-security-baseline. Keep it up to date.

## 1. Secrets (API keys, passwords, signing keys)

**Rule:** a secret lives only on the API server, in its secret manager. It never goes into the websites, the app, a `NEXT_PUBLIC_` or `VITE_` setting, git, chat or email.

**Secrets of the API.** Only `services/api` reads these:

| Name | What it is |
|---|---|
| `DATABASE_URL` | Database address and password |
| `JWT_SECRET` | Signs every sign-in (48+ random characters) |
| `CREDENTIALS_ENCRYPTION_KEY` | Encrypts the payment provider keys saved in Admin > Payment providers |
| `SMTP_*` | Email sending |
| `PAYPAL_*`, `APS_*`, Network keys | Payment providers. These are better entered in Admin > Payment providers, where they are stored encrypted. |
| `TRACK17_WEBHOOK_SECRET` | Tracking webhooks |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Push notifications |
| `S3_*` / `R2_*` | Cloud storage, if used |

**What the websites and the app may know.** Only public addresses (`NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_SITE_URL`, `API_BASE_URL` for the app). Anything sent to a browser or packed into the app can be read by anyone.

**Secret manager (provider-neutral).** Use Infisical (open source, cloud or self-hosted) or Doppler. Both inject the secrets as environment variables when the API starts, so the code does not change and no `.env` file stays on the server:

```
infisical run --env=prod -- npm start        # or: doppler run -- npm start
```

On AWS, use Secrets Manager with the same names. On Google Cloud, use Secret Manager.

**Checks:**
- Run `node scripts/check-secrets.js` before every push.
- `.gitignore` must list `.env`, `private-uploads`, `uploads`, `*.pem` and `backups`.

**If a secret leaked** (it was in git, a chat, a screenshot):
1. Change it at its provider. A `JWT_SECRET` change signs everybody out.
2. Remove it from git history (`git filter-repo`). Do not just delete the file.

## 2. Sign-in, two-step sign-in (MFA) and sessions

**Two-step sign-in is required** for `admin`, `supplier` and `hub_staff` accounts. This is set by `REQUIRE_MFA_ROLES` in `.env` (`admin,supplier,hub_staff`; `off` turns it off; it is always off during the automatic tests). The portals patch makes `admin,supplier,hub_staff` the default.
- Until such an account turns it on, it can only reach its own account and the two-step setup. Everything else answers `403 mfa_setup_required`, and the portals then show the setup screen.
- Once on, it cannot be turned off for these roles.
- For buyers it stays optional.

**How the two-step code works:**
- The code is only accepted with the 5-minute ticket that the right password gives.
- 5 wrong codes and the password must be entered again.

**Every request checks the account in the database.** A removed, deleted or disabled account, a changed role, or a password change or reset ends its sign-ins at once.

**What the sessions are:**
- Sign-in tokens last 7 days.
- The API uses `Authorization: Bearer` tokens, not cookies. Other websites cannot send them, so the API needs no CSRF token.
- The storefront keeps its token in a `SameSite=Lax` cookie that is `Secure` on https.
- Making that cookie `HttpOnly` needs the storefront to call the API through its own Next.js server. That is planned as a separate project.

## 3. Who can see what (authorization)

**Every route checks on the server who is asking:**
- **Buyers:** their own orders, addresses, returns and carts.
- **Suppliers:** their own orders, products and verification.
- **Hubs:** their own hub.
- **Admins:** the pages their owner gave them.

Changing an id in the address or the request never shows someone else's data.

**Private files** (business licenses, delivery proof photos) are opened only by a signed link that lasts 12 hours.

## 4. Input and output

**Input:**
- Every database query uses parameters (`$1, $2`), never text pasted into SQL.
- `middleware/inputGuard.js` refuses `__proto__` / `constructor` keys and absurd shapes before any route. Each route then checks its own fields.

**Output:**
- React and Flutter encode what they show.
- Emails encode typed names and product names (`escapeHtml`).
- The pages the API serves (reset password, delivery proof) encode their values.

## 5. Rate limits

| What | Limit |
|---|---|
| Sign-in | 10 tries per 15 minutes per address |
| Sign-up | 10 per hour |
| Password reset | 5 per 15 minutes |
| Two-step code | 10 per 15 minutes |
| Orders | 30 per hour |
| Payments | 20 per 15 minutes |
| Promo codes | 20 per 15 minutes |
| Delivery codes | 20 per 15 minutes |
| **The whole API** | `RATE_LIMIT_PER_MINUTE` per address, 600 by default; pictures are not counted |

Answer when over the limit: `429` with `Retry-After`.

With several API servers, move the counters to Redis.

## 6. Security log

**What is recorded** in `security_events` (migration 158), and printed as `[security] {...}` lines:
- sign-ins, and failed ones
- two-step codes and expired sign-in steps
- password changes, resets and reset requests
- two-step sign-in turned on or off
- refused admin pages
- refused sessions
- too many tries

It never holds a password, a code or a token. The same event from the same address is written at most once a minute.

**Reading it:** the owner reads it at `GET /admin/security-events?kind=login_failed&email=...&limit=200`.

**Keeping it:** it is kept 365 days. Send the console lines to your log service (Better Stack, Grafana Loki, CloudWatch) and set an alert for many `login_failed` events.

## 7. Encrypted backups

`scripts/backup/backup.sh` runs every night from cron on the live server. It:
- dumps the database and the files (`uploads`, `private-uploads`)
- encrypts them with AES-256 using a passphrase file only root can read
- copies them off the server with rclone (R2, B2, S3...)
- keeps `KEEP_DAYS` days
- writes a SHA-256 checksum

Settings go in `/etc/leap-backup.env` (described at the top of the script).

**Keep the passphrase also off the server, in a password manager.** Without it the backups cannot be opened.

**Test a restore once a month:** `scripts/backup/restore.sh <file>` restores into a separate `leap_restore_test` database and checks the checksum first.

## 8. Libraries (dependencies)

`powershell -ExecutionPolicy Bypass -File .\scripts\security-audit.ps1` writes `Downloads\leap-audit.txt`. It contains `npm audit` and `npm outdated` for every project, `flutter pub outdated`, and the secrets check. It changes nothing.

**Updating:**
1. Security fixes first.
2. Stay within the same major version.
3. Run the tests after each update (`npm test`, `flutter test`).
4. Major upgrades one at a time, on a branch.

## 9. HTTPS and headers

- **Live server:** put the live sites behind Cloudflare, or a web server with automatic certificates (Caddy).
- **API settings:** set `TRUST_PROXY=1` and `CORS_ORIGINS` to your own sites.
- **API headers:** the API sends `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and HSTS on https.
- **Storefront headers:** the storefront sends the same plus a basic Content-Security-Policy (`next.config.ts`).
