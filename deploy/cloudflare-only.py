#!/usr/bin/env python3
# patch-cloudflare-only: the names that go through Cloudflare (api., beta., admin., www. and the main domain) accept connections ONLY from
# Cloudflare at this server. Anyone who connects to the server's address directly and asks for one of them is cut off, so nobody can go around
# Cloudflare. The names that go straight to the server for China (hub., supplier., api-cn.) are not touched: api-cn shares a block with api,
# so the rule matches by name.
# Still allowed for every name: the server itself (its own addresses and 127.0.0.1 / ::1), so the website's server always reaches the API.
#
# Run as root:  python3 /srv/leap/app/deploy/cloudflare-only.py          (shows what it would change, changes nothing)
#               python3 /srv/leap/app/deploy/cloudflare-only.py --write  (changes it, checks it with caddy validate, reloads Caddy)
#               python3 /srv/leap/app/deploy/cloudflare-only.py --undo   (puts the old file back, reloads Caddy)
# A copy of the old file is kept (Caddyfile.before-cloudflare-only). If the Caddy check fails, nothing is changed.
# It never prints the password lines of the Caddyfile.
# Cloudflare's address list: https://www.cloudflare.com/ips/ (last changed 28 Sep 2023; the same list the API uses, middleware/cloudflareIp.js).
import os, re, shutil, subprocess, sys, tempfile

CADDY = os.environ.get('CADDYFILE', '/etc/caddy/Caddyfile')
CADDY_BIN = os.environ.get('CADDY_BIN', 'caddy')
DOMAIN = os.environ.get('LEAP_DOMAIN', 'leapautoparts.com')
THROUGH_CLOUDFLARE = ['api.' + DOMAIN, 'beta.' + DOMAIN, 'admin.' + DOMAIN, 'www.' + DOMAIN, DOMAIN]
MARK = 'patch-cloudflare-only'
BACKUP = CADDY + '.before-cloudflare-only'
CLOUDFLARE = [
    '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20',
    '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13',
    '131.0.72.0/22', '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]
write = '--write' in sys.argv
undo = '--undo' in sys.argv


def stop(msg, code=1):
    print(msg)
    sys.exit(code)


def own_addresses():
    """This server's own addresses (the website's server reaches the API through them, or through 127.0.0.1)."""
    out = ['127.0.0.1/8', '::1']
    try:
        r = subprocess.run(['ip', '-o', 'addr', 'show'], capture_output=True, text=True, timeout=10)
        for m in re.finditer(r'\binet6? ([0-9a-fA-F:.]+)/\d+ .*?scope global', r.stdout):
            out.append(m.group(1))
    except Exception:
        pass
    return list(dict.fromkeys(out))


def hidden(line):
    """A line safe to print: password hashes are hidden."""
    return re.sub(r'\$2[aby]\$\S+', '<hidden>', line)


def blocks(text):
    """The top-level site blocks: (start line, end line, addresses)."""
    lines = text.split('\n')
    out = []
    i = 0
    while i < len(lines):
        raw = lines[i]
        s = raw.split('#', 1)[0].rstrip()
        if raw[:1] not in (' ', '\t') and s.endswith('{') and not s.startswith('(') and s != '{':
            depth = 0
            for j in range(i, len(lines)):
                code = lines[j].split('#', 1)[0]
                code = re.sub(r'"(?:[^"\\]|\\.)*"', '', code)
                depth += code.count('{') - code.count('}')
                if depth == 0:
                    break
            addrs = [a.strip().lower() for a in s[:-1].split(',') if a.strip()]
            out.append((i, j, addrs))
            i = j + 1
            continue
        if raw[:1] not in (' ', '\t') and s.endswith('{'):
            # a snippet or the global options: skip to its end
            depth = 0
            for j in range(i, len(lines)):
                code = re.sub(r'"(?:[^"\\]|\\.)*"', '', lines[j].split('#', 1)[0])
                depth += code.count('{') - code.count('}')
                if depth == 0:
                    break
            i = j + 1
            continue
        i += 1
    return out


def host_of(addr):
    a = re.sub(r'^https?://', '', addr)
    return a.split('/')[0].split(':')[0]


def change(text):
    lines = text.split('\n')
    allowed = CLOUDFLARE + own_addresses()
    found = []
    for start, end, addrs in reversed(blocks(text)):
        names = [host_of(a) for a in addrs]
        limited = [n for n in names if n in THROUGH_CLOUDFLARE]
        if not limited:
            continue
        found.append((names, limited))
        indent = '\t'
        add = [
            f'{indent}# {MARK}: {", ".join(limited)}: through Cloudflare only; a direct connection to this server for them is cut off.',
            f'{indent}# (Other names in this block are not limited. Undo: python3 /srv/leap/app/deploy/cloudflare-only.py --undo)',
            f'{indent}@leap_not_cloudflare {{',
            f'{indent}\thost {" ".join(limited)}',
            f'{indent}\tnot remote_ip {" ".join(allowed)}',
            f'{indent}}}',
            f'{indent}abort @leap_not_cloudflare',
        ]
        lines[start + 1:start + 1] = add
    return '\n'.join(lines), list(reversed(found))


def validate(text):
    d = os.path.dirname(os.path.abspath(CADDY))
    fd, tmp = tempfile.mkstemp(prefix='.Caddyfile.check-', dir=d)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
        r = subprocess.run([CADDY_BIN, 'validate', '--config', tmp, '--adapter', 'caddyfile'], capture_output=True, text=True, timeout=60)
        return r.returncode == 0, (r.stderr or r.stdout).strip()
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def save(p, text):
    st = os.stat(p)
    tmp = p + '.cloudflare-only-tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(text)
    os.chmod(tmp, st.st_mode & 0o7777)
    os.chown(tmp, st.st_uid, st.st_gid)
    os.replace(tmp, p)


def reload_caddy():
    if os.environ.get('CADDY_NO_RELOAD'):
        return print('Caddy reload skipped (test).')
    r = subprocess.run(['systemctl', 'reload', 'caddy'], capture_output=True, text=True)
    if r.returncode != 0:
        stop('Caddy did not reload: ' + hidden((r.stderr or r.stdout).strip()[-400:]))
    print('Caddy reloaded.')


if os.geteuid() != 0 and not os.environ.get('CADDY_TEST'):
    stop('Run this as root (ssh root@...).')
try:
    text = open(CADDY, encoding='utf-8').read()
except OSError as e:
    stop(f'Cannot read {CADDY}: {e}')

if undo:
    if not os.path.exists(BACKUP):
        stop('Nothing to undo: no copy of the old file was found.')
    old = open(BACKUP, encoding='utf-8').read()
    ok, msg = validate(old)
    if not ok:
        stop('The old file does not pass the Caddy check; nothing changed:\n' + hidden(msg[-600:]))
    save(CADDY, old)
    print('The old Caddyfile is back.')
    reload_caddy()
    sys.exit(0)

if MARK in text:
    stop('Nothing to do: already applied. (To take it off: --undo)', 0)

new, found = change(text)
if not found:
    stop('No block for ' + ', '.join(THROUGH_CLOUDFLARE) + ' was found in ' + CADDY + '. Nothing changed.')
print('These names will accept connections only from Cloudflare (and from this server itself):')
for names, limited in found:
    other = [n for n in names if n not in limited]
    print('  ' + ', '.join(limited) + (f'   (same block, NOT limited: {", ".join(other)})' if other else ''))
print('Not touched: every other name (hub, supplier, api-cn ... stay open directly).')
ok, msg = validate(new)
if not ok:
    stop('The Caddy check failed, so nothing was changed:\n' + hidden(msg[-600:]))
print('Caddy check: OK.')
if not write:
    stop('Nothing changed yet. To apply it: python3 ' + os.path.abspath(__file__) + ' --write', 0)
shutil.copy2(CADDY, BACKUP)
save(CADDY, new)
print(f'Saved. The old file is kept as {BACKUP}.')
reload_caddy()
print('Done. Test: the shop through Cloudflare still opens; https://api.' + DOMAIN + ' with the server address forced (curl --resolve) is cut off.')
