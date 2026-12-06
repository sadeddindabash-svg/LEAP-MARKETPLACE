#!/usr/bin/env python3
# patch-leap-decides-share: link previews for shared product pages (WhatsApp, Telegram, Facebook, X, LinkedIn, Slack, Discord...).
# The beta site asks for a password (Caddy basic_auth), so those apps cannot read a product page and show a bare link. This lets ONLY their
# link readers open ONLY product pages (/products/... and /ar/products/...) without the password; every other visitor and page keeps it.
# Run as root:  python3 /srv/leap/app/deploy/caddy-share-previews.py          (shows what it would change)
#               python3 /srv/leap/app/deploy/caddy-share-previews.py --write  (changes it, checks it with caddy validate, reloads Caddy)
# A copy of the old file is kept (Caddyfile.before-share-previews); if the check fails nothing is changed. It never prints the password lines.
# Undo:  cp /etc/caddy/Caddyfile.before-share-previews /etc/caddy/Caddyfile && systemctl reload caddy
import re, subprocess, sys, shutil, os

PATH = os.environ.get('CADDYFILE', '/etc/caddy/Caddyfile')
HOST = os.environ.get('BETA_HOST', 'beta.leapautoparts.com')
NAME = '@leap_needs_password'
BOTS = r'(?i)(whatsapp|facebookexternalhit|facebot|meta-externalagent|telegrambot|twitterbot|linkedinbot|slackbot|slack-imgproxy|discordbot|skypeuripreview|pinterest|redditbot|applebot|viber|snapchat|embedly|iframely)'
write = '--write' in sys.argv

def stop(msg, code=1):
    print(msg)
    sys.exit(code)

try:
    text = open(PATH, encoding='utf-8').read()
except OSError as e:
    stop(f'Cannot read {PATH}: {e}. Run this as root (or set CADDYFILE=/path/to/Caddyfile).')
if NAME in text:
    stop('already: product pages are already open to link previews. Nothing to do.', 0)

lines = text.split('\n')
# the site block whose address line names the beta host
start = next((i for i, l in enumerate(lines) if HOST in l and l.rstrip().endswith('{') and not l.lstrip().startswith('#')), None)
if start is None:
    stop(f'No site block for {HOST} found in {PATH}. Nothing changed.')
depth = 0; end = None
for i in range(start, len(lines)):
    s = re.sub(r'#.*$', '', lines[i])
    depth += s.count('{') - s.count('}')
    if depth == 0:
        end = i; break
if end is None:
    stop('Could not find the end of the beta site block. Nothing changed.')
auth = [i for i in range(start + 1, end) if re.match(r'^\s*(basic_auth|basicauth)\b', lines[i])]
if not auth:
    stop(f'The {HOST} block has no basic_auth line (maybe it imports a snippet). Nothing changed; send me the line numbers of its basic_auth.')
if len(auth) > 1:
    stop(f'The {HOST} block has {len(auth)} basic_auth lines (lines {", ".join(str(i + 1) for i in auth)}). Nothing changed; tell me and I will adapt it.')
i = auth[0]
m = re.match(r'^(\s*)(basic_auth|basicauth)(\s+)(\S+)?(.*)$', lines[i])
indent, word, rest_token = m.group(1), m.group(2), m.group(4)
if rest_token and rest_token.startswith('@'):
    stop(f'basic_auth on line {i + 1} already has a matcher ({rest_token}). Nothing changed; tell me and I will adapt it.')
if rest_token and rest_token.startswith('/'):
    stop(f'basic_auth on line {i + 1} only covers the path {rest_token}. Nothing changed; tell me and I will adapt it.')
matcher = [
    f'{indent}# share previews: link readers may open product pages without the password (deploy/caddy-share-previews.py)',
    f'{indent}{NAME} {{',
    f'{indent}\tnot {{',
    f'{indent}\t\tpath /products/* /ar/products/*',
    f'{indent}\t\theader_regexp User-Agent {BOTS}',
    f'{indent}\t}}',
    f'{indent}}}',
]
new_line = re.sub(r'^(\s*)(basic_auth|basicauth)\b', lambda mm: f'{mm.group(1)}{mm.group(2)} {NAME}', lines[i], count=1)
out = lines[:i] + matcher + [new_line] + lines[i + 1:]
print(f'{PATH}: site block {HOST} (lines {start + 1}-{end + 1}), {word} on line {i + 1}.')
print('Adds the matcher above it and changes that line to:  ' + f'{indent.strip()}{word} {NAME} ' + '{')
if not write:
    stop('Dry run: nothing changed. Run again with --write to apply.', 0)
backup = PATH + '.before-share-previews'
shutil.copy2(PATH, backup)
tmp = PATH + '.share-previews.tmp'
open(tmp, 'w', encoding='utf-8').write('\n'.join(out))
check = subprocess.run(['caddy', 'validate', '--config', tmp, '--adapter', 'caddyfile'], capture_output=True, text=True)
if check.returncode != 0:
    os.remove(tmp)
    last = [l for l in (check.stderr or check.stdout).strip().split('\n') if l.strip()][-1:] or ['(no message)']
    stop('caddy validate failed, nothing changed: ' + re.sub(r'\$2[aby]\$\S+', '<hash>', last[0])[:300])
shutil.copymode(PATH, tmp)
os.replace(tmp, PATH)
r = subprocess.run(['systemctl', 'reload', 'caddy'], capture_output=True, text=True)
if r.returncode != 0:
    shutil.copy2(backup, PATH)
    subprocess.run(['systemctl', 'reload', 'caddy'])
    stop('Caddy did not reload, so the old file was put back. Nothing changed.')
print('Done: product pages are open to link previews; everything else still asks for the password.')
print('Undo: cp ' + backup + ' ' + PATH + ' && systemctl reload caddy')
