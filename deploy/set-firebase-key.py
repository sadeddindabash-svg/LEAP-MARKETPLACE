#!/usr/bin/env python3
# patch-firebase-push: puts the Firebase server key (the service-account .json downloaded from Firebase > Project settings >
# Service accounts) into /etc/leap/api.env as FIREBASE_SERVICE_ACCOUNT_JSON, on one line, the way the API reads it.
#   python3 /srv/leap/app/deploy/set-firebase-key.py /root/firebase-key.json
# Run as root. It keeps a copy of the old file (api.env.before-firebase-key), keeps the file's owner and permissions, prints only the
# Firebase project name (never the key), and deletes the uploaded key file afterwards. Then deploy, so the API restarts with it.
import json, os, sys

ENV = os.environ.get('LEAP_API_ENV', '/etc/leap/api.env')
KEY = 'FIREBASE_SERVICE_ACCOUNT_JSON'

def stop(msg):
    print(msg)
    sys.exit(1)

if len(sys.argv) != 2:
    stop('Use: python3 set-firebase-key.py /root/firebase-key.json')
src = sys.argv[1]
try:
    data = json.load(open(src, encoding='utf-8'))
except Exception as e:
    stop(f'Cannot read {src} as JSON ({type(e).__name__}). Copy the downloaded key file again.')
if data.get('type') != 'service_account' or not data.get('private_key') or not data.get('client_email') or not data.get('project_id'):
    stop('This is not a Firebase service-account key. Download it from Firebase > Project settings > Service accounts > Generate new private key.')
one_line = json.dumps(data, separators=(',', ':'))
if "'" in one_line:
    stop('The key contains a quote character that cannot be stored safely. Tell Claude.')

try:
    text = open(ENV, encoding='utf-8').read()
except OSError as e:
    stop(f'Cannot read {ENV}: {e}. Run this as root.')
lines = text.splitlines()
new_line = f"{KEY}='{one_line}'"
found = False
for i, l in enumerate(lines):
    if l.lstrip().startswith(KEY + '=') or l.lstrip().startswith('export ' + KEY + '='):
        lines[i] = new_line
        found = True
if not found:
    lines.append(new_line)
out = '\n'.join(lines) + '\n'

st = os.stat(ENV)
backup = ENV + '.before-firebase-key'
if not os.path.exists(backup):
    with open(backup, 'w', encoding='utf-8') as f:
        f.write(text)
    os.chmod(backup, 0o600)
    os.chown(backup, st.st_uid, st.st_gid)
tmp = ENV + '.firebase-tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    f.write(out)
os.chmod(tmp, st.st_mode & 0o7777)
os.chown(tmp, st.st_uid, st.st_gid)
os.replace(tmp, ENV)

# the uploaded copy of the key is no longer needed on the server
try:
    size = os.path.getsize(src)
    with open(src, 'r+b') as f:
        f.write(b'\0' * size)
    os.remove(src)
    removed = True
except OSError:
    removed = False

print(f"Saved {KEY} for Firebase project: {data['project_id']}")
print(f'{ENV} updated (old copy: {backup}).' + (' The uploaded key file was deleted.' if removed else f' Delete {src} yourself.'))
print('Next: deploy, so the API restarts with it.')
