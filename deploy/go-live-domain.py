#!/usr/bin/env python3
# patch-go-live-domain: LAUNCH DAY ONLY. Moves the new storefront from beta.leapautoparts.com to leapautoparts.com.
#   - Caddy: turns on leapautoparts.com (no password, old Odoo links redirected), sends www. and beta. to it, page for page.
#   - /etc/leap/api.env: STOREFRONT_URL=https://leapautoparts.com, adds it to CORS_ORIGINS, STOREFRONT_HOST=leapautoparts.com
#     (deploy.sh reads STOREFRONT_HOST, so the next deploy builds the storefront with the final address).
# Run as root:  python3 /srv/leap/app/deploy/go-live-domain.py          (shows what it would change, changes nothing)
#               python3 /srv/leap/app/deploy/go-live-domain.py --write  (changes it, checks Caddy with caddy validate, reloads)
# Then deploy (rebuilds the storefront), and in Cloudflare point leapautoparts.com and www to this server.
# Copies of the old files are kept (*.before-go-live). If the Caddy check fails, nothing is changed.
# Undo:  python3 /srv/leap/app/deploy/go-live-domain.py --undo   (puts both files back and reloads Caddy; then deploy again)
# It never prints the password lines of the Caddyfile or any value of api.env other than the three it sets.
import os, re, shutil, subprocess, sys

CADDY = os.environ.get('CADDYFILE', '/etc/caddy/Caddyfile')
ENV = os.environ.get('LEAP_API_ENV', '/etc/leap/api.env')
HERE = os.path.dirname(os.path.abspath(__file__))
REDIRECTS_SRC = os.path.join(HERE, 'odoo-redirects.caddy')
REDIRECTS = os.path.join(os.path.dirname(CADDY), 'odoo-redirects.caddy')
APEX = os.environ.get('LEAP_DOMAIN', 'leapautoparts.com')
BETA = 'beta.' + APEX
URL = 'https://' + APEX
write = '--write' in sys.argv
undo = '--undo' in sys.argv
problems = []

def stop(msg, code=1):
    print(msg)
    sys.exit(code)

def read(p):
    try:
        return open(p, encoding='utf-8').read()
    except OSError as e:
        stop(f'Cannot read {p}: {e}. Run this as root.')

def save(p, text):
    # same owner and permissions as before; written to a temp file first, then moved into place
    st = os.stat(p)
    tmp = p + '.go-live-tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
    os.chmod(tmp, st.st_mode & 0o7777)
    os.chown(tmp, st.st_uid, st.st_gid)
    os.replace(tmp, p)

def reload_caddy():
    r = subprocess.run(['systemctl', 'reload', 'caddy'], capture_output=True, text=True)
    if r.returncode != 0:
        stop('Caddy did not reload: ' + (r.stderr or r.stdout).strip()[-400:])
    print('Caddy reloaded.')

if os.geteuid() != 0:
    stop('Run this as root (ssh root@...).')

if undo:
    done = False
    for p in (CADDY, ENV):
        b = p + '.before-go-live'
        if os.path.exists(b):
            st = os.stat(p) if os.path.exists(p) else None
            shutil.copy2(b, p)
            if st:
                os.chown(p, st.st_uid, st.st_gid)
            print(f'put back   {p}')
            done = True
    if not done:
        stop('Nothing to undo (no *.before-go-live copies found).', 0)
    reload_caddy()
    print('Now deploy again so the storefront is rebuilt with the beta address.')
    sys.exit(0)

# ---------- Caddy ----------
caddy = read(CADDY)
lines = caddy.split('\n')

def is_site_line(l, host):
    if l.lstrip().startswith('#') or not l.rstrip().endswith('{'):
        return False
    hosts = [h.strip() for h in l.rstrip()[:-1].split(',')]
    return host in hosts

def block_end(start):
    depth = 0
    for i in range(start, len(lines)):
        s = re.sub(r'#.*$', '', lines[i])
        depth += s.count('{') - s.count('}')
        if depth == 0:
            return i
    return None

caddy_changes = []
apex_on = any(is_site_line(l, APEX) for l in lines)
if apex_on:
    print(f'already   Caddy: {APEX} is already turned on.')
else:
    new_blocks = [
        f'# patch-go-live-domain: the storefront on the final address (no password); old Odoo links are redirected',
        f'{APEX} {{',
        '\timport security',
        f'\timport {REDIRECTS}',
        '\treverse_proxy localhost:3000',
        '}',
        f'www.{APEX} {{',
        '\timport security',
        f'\tredir {URL}{{uri}} permanent',
        '}',
    ]
    # the commented "PHASE 7 ONLY" example at the bottom is replaced by the real blocks
    p7 = next((i for i, l in enumerate(lines) if l.lstrip().startswith('#') and 'PHASE 7' in l), None)
    if p7 is not None:
        j = p7 + 1
        while j < len(lines) and lines[j].lstrip().startswith('#'):
            j += 1
        lines[p7:j] = new_blocks
    else:
        lines += [''] + new_blocks
    caddy_changes.append(f'turn on {APEX} (storefront, Odoo redirects) and send www.{APEX} to it')

b = next((i for i, l in enumerate(lines) if is_site_line(l, BETA)), None)
if b is None:
    problems.append(f'No site block for {BETA} found in {CADDY}.')
else:
    e = block_end(b)
    if e is None:
        problems.append(f'Could not find the end of the {BETA} block.')
    else:
        body = lines[b + 1:e]
        redir_line = f'\tredir {URL}{{uri}} permanent'
        if any(l.strip() == redir_line.strip() for l in body):
            print(f'already   Caddy: {BETA} already sends visitors to {APEX}.')
        else:
            lines[b + 1:e] = [
                f'\t# patch-go-live-domain: the beta address now sends every page to the final address (old copy: Caddyfile.before-go-live)',
                '\timport security',
                redir_line,
            ]
            caddy_changes.append(f'send every page of {BETA} to the same page on {APEX} (the beta password goes with it)')

new_caddy = '\n'.join(lines)

redirects_text = read(REDIRECTS_SRC)
redirects_old = open(REDIRECTS, encoding='utf-8').read() if os.path.exists(REDIRECTS) else None
if redirects_old == redirects_text:
    print(f'already   {REDIRECTS} is up to date.')
else:
    caddy_changes.append(f'{"update" if redirects_old is not None else "create"} {REDIRECTS} (old Odoo links)')

# ---------- api.env ----------
env = read(ENV)
env_lines = env.split('\n')

def get(key):
    v = None
    for l in env_lines:
        m = re.match(rf'^\s*{key}=(.*)$', l)
        if m:
            v = m.group(1).strip().strip('"').strip("'")
    return v

def put(key, value):
    for i, l in enumerate(env_lines):
        if re.match(rf'^\s*{key}=', l):
            env_lines[i] = f'{key}={value}'
            return
    while env_lines and env_lines[-1] == '':
        env_lines.pop()
    env_lines.append(f'{key}={value}')
    env_lines.append('')

env_changes = []
if get('STOREFRONT_URL') != URL:
    put('STOREFRONT_URL', URL)
    env_changes.append(f'STOREFRONT_URL={URL}  (links in emails, quotations and payments)')
cors = [c.strip().rstrip('/') for c in (get('CORS_ORIGINS') or '').split(',') if c.strip()]
if cors and URL not in cors:
    put('CORS_ORIGINS', ','.join([URL] + cors))
    env_changes.append(f'CORS_ORIGINS: {URL} added (the others stay)')
if get('STOREFRONT_HOST') != APEX:
    put('STOREFRONT_HOST', APEX)
    env_changes.append(f'STOREFRONT_HOST={APEX}  (the next deploy builds the storefront with this address)')
new_env = '\n'.join(env_lines)

# ---------- report / write ----------
for c in caddy_changes:
    print(f'change    Caddy: {c}')
for c in env_changes:
    print(f'change    {ENV}: {c}')
if problems:
    for p in problems:
        print(f'PROBLEM   {p}')
    stop('\nNothing was changed, because of the problem(s) above. Send me this output.')
if not caddy_changes and not env_changes:
    stop('\nEverything is already done. Nothing to change.', 0)
if not write:
    stop('\nDry run only. Add --write to apply.', 0)

# check the new Caddy setup before touching anything
caddy_dir = os.path.dirname(CADDY)
test_redirects = REDIRECTS + '.go-live-test'
test_caddy = CADDY + '.go-live-test'
open(test_redirects, 'w', encoding='utf-8').write(redirects_text)
open(test_caddy, 'w', encoding='utf-8').write(new_caddy.replace(f'import {REDIRECTS}', f'import {test_redirects}'))
r = subprocess.run(['caddy', 'validate', '--config', test_caddy, '--adapter', 'caddyfile'], capture_output=True, text=True)
os.remove(test_caddy); os.remove(test_redirects)
if r.returncode != 0:
    msg = '\n'.join(l for l in (r.stderr + r.stdout).splitlines() if 'basic' not in l.lower())[-1500:]
    stop('The Caddy check failed, so nothing was changed:\n' + msg)
print('Caddy check: valid.')

if caddy_changes:
    if not os.path.exists(CADDY + '.before-go-live'):
        shutil.copy2(CADDY, CADDY + '.before-go-live')
    if redirects_old != redirects_text:
        open(REDIRECTS, 'w', encoding='utf-8').write(redirects_text)
        os.chmod(REDIRECTS, 0o644)
    if new_caddy != caddy:
        save(CADDY, new_caddy)
if env_changes:
    if not os.path.exists(ENV + '.before-go-live'):
        shutil.copy2(ENV, ENV + '.before-go-live')
    save(ENV, new_env)
    print(f'{ENV} saved (old copy: api.env.before-go-live).')
if caddy_changes:
    reload_caddy()
print('\nDone. Next: deploy (rebuilds the storefront and restarts the API with the new settings),')
print(f'then in Cloudflare point {APEX} and www to this server.')
