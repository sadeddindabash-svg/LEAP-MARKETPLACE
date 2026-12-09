#!/usr/bin/env node
/* patch-firebase-push: phone push notifications (and their sound) for the LEAP app.
 *   App: the Google services Gradle plugin, so the Android build reads android/app/google-services.json (Firebase project
 *     "LEAP Auto Parts"). Without it the app never registers for push.
 *   Server: deploy/set-firebase-key.py puts the Firebase server key into /etc/leap/api.env (prints nothing secret).
 *   node scripts/patch-firebase-push.js            dry run
 *   node scripts/patch-firebase-push.js --write    applies it
 */
const DATA = {"created": [{"file": "deploy/set-firebase-key.py", "what": "puts the Firebase server key into /etc/leap/api.env (run as root, prints nothing secret)", "text": "#!/usr/bin/env python3\n# patch-firebase-push: puts the Firebase server key (the service-account .json downloaded from Firebase > Project settings >\n# Service accounts) into /etc/leap/api.env as FIREBASE_SERVICE_ACCOUNT_JSON, on one line, the way the API reads it.\n#   python3 /srv/leap/app/deploy/set-firebase-key.py /root/firebase-key.json\n# Run as root. It keeps a copy of the old file (api.env.before-firebase-key), keeps the file's owner and permissions, prints only the\n# Firebase project name (never the key), and deletes the uploaded key file afterwards. Then deploy, so the API restarts with it.\nimport json, os, sys\n\nENV = os.environ.get('LEAP_API_ENV', '/etc/leap/api.env')\nKEY = 'FIREBASE_SERVICE_ACCOUNT_JSON'\n\ndef stop(msg):\n    print(msg)\n    sys.exit(1)\n\nif len(sys.argv) != 2:\n    stop('Use: python3 set-firebase-key.py /root/firebase-key.json')\nsrc = sys.argv[1]\ntry:\n    data = json.load(open(src, encoding='utf-8'))\nexcept Exception as e:\n    stop(f'Cannot read {src} as JSON ({type(e).__name__}). Copy the downloaded key file again.')\nif data.get('type') != 'service_account' or not data.get('private_key') or not data.get('client_email') or not data.get('project_id'):\n    stop('This is not a Firebase service-account key. Download it from Firebase > Project settings > Service accounts > Generate new private key.')\none_line = json.dumps(data, separators=(',', ':'))\nif \"'\" in one_line:\n    stop('The key contains a quote character that cannot be stored safely. Tell Claude.')\n\ntry:\n    text = open(ENV, encoding='utf-8').read()\nexcept OSError as e:\n    stop(f'Cannot read {ENV}: {e}. Run this as root.')\nlines = text.splitlines()\nnew_line = f\"{KEY}='{one_line}'\"\nfound = False\nfor i, l in enumerate(lines):\n    if l.lstrip().startswith(KEY + '=') or l.lstrip().startswith('export ' + KEY + '='):\n        lines[i] = new_line\n        found = True\nif not found:\n    lines.append(new_line)\nout = '\\n'.join(lines) + '\\n'\n\nst = os.stat(ENV)\nbackup = ENV + '.before-firebase-key'\nif not os.path.exists(backup):\n    with open(backup, 'w', encoding='utf-8') as f:\n        f.write(text)\n    os.chmod(backup, 0o600)\n    os.chown(backup, st.st_uid, st.st_gid)\ntmp = ENV + '.firebase-tmp'\nwith open(tmp, 'w', encoding='utf-8') as f:\n    f.write(out)\nos.chmod(tmp, st.st_mode & 0o7777)\nos.chown(tmp, st.st_uid, st.st_gid)\nos.replace(tmp, ENV)\n\n# the uploaded copy of the key is no longer needed on the server\ntry:\n    size = os.path.getsize(src)\n    with open(src, 'r+b') as f:\n        f.write(b'\\0' * size)\n    os.remove(src)\n    removed = True\nexcept OSError:\n    removed = False\n\nprint(f\"Saved {KEY} for Firebase project: {data['project_id']}\")\nprint(f'{ENV} updated (old copy: {backup}).' + (' The uploaded key file was deleted.' if removed else f' Delete {src} yourself.'))\nprint('Next: deploy, so the API restarts with it.')\n"}], "replaced": [], "anchored": [{"file": "apps/mobile/android/settings.gradle.kts", "what": "the Google services Gradle plugin (reads google-services.json)", "done": "patch-firebase-push", "pairs": [["    id(\"org.jetbrains.kotlin.android\") version \"2.3.20\" apply false", "    id(\"org.jetbrains.kotlin.android\") version \"2.3.20\" apply false\n    id(\"com.google.gms.google-services\") version \"4.4.2\" apply false      // patch-firebase-push: Firebase push (google-services.json)", false]]}, {"file": "apps/mobile/android/app/build.gradle.kts", "what": "apply the Google services plugin", "done": "patch-firebase-push", "pairs": [["plugins {\n    id(\"com.android.application\")", "plugins {\n    id(\"com.android.application\")\n    id(\"com.google.gms.google-services\")      // patch-firebase-push: reads android/app/google-services.json (Firebase push)", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-firebase-push`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy, put the key on the server, deploy again, and rebuild the app.");
