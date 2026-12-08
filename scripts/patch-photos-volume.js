#!/usr/bin/env node
/**
 * Photos on the Hetzner volume: adds scripts/move-uploads-to-volume.sh (run on the server as root; a dry run unless --go).
 * It copies the photo folders to the volume and attaches them back at the same paths (bind mount): no code changes, the backup
 * still sees the photos. The API stops only for the final copy; the old folders are kept until you delete them.
 *   node scripts/patch-photos-volume.js            dry run
 *   node scripts/patch-photos-volume.js --write    applies it
 */
const DATA = {"created": [{"file": "scripts/move-uploads-to-volume.sh", "what": "moves the photo folders to the Hetzner volume (dry run unless --go)", "text": "#!/usr/bin/env bash\n# patch-photos-volume: moves the API's photo folders (services/api/uploads and private-uploads) to the Hetzner volume, and attaches them back at the\n# SAME paths (a bind mount), so the API, Caddy and the nightly backup see ordinary folders and nothing else changes.\n#   Run as root on the server.   Dry run (changes nothing):  bash move-uploads-to-volume.sh /mnt/HC_Volume_...\n#                                 Do it:                     bash move-uploads-to-volume.sh /mnt/HC_Volume_... --go\n# The API stops only for the final copy (seconds). The old folders are KEPT on the main disk as *.before-volume-DATE until you delete them.\nset -euo pipefail\nVOL=\"${1:-}\"; GO=\"${2:-}\"\nAPI_DIR=/srv/leap/app/services/api\nFOLDERS=\"uploads private-uploads\"\nSTAMP=\"$(date +%Y%m%d-%H%M)\"\ndie() { echo \"STOPPED: $*\"; exit 1; }\nstep() { echo \"== $*\"; }\n\n[ \"$(id -u)\" = 0 ] || die \"run this as root\"\n[ -n \"$VOL\" ] || die \"give the volume folder, e.g. /mnt/HC_Volume_107798741\"\nmountpoint -q \"$VOL\" || die \"$VOL is not a mounted volume\"\n[ \"$(df --output=target \"$API_DIR\" | tail -1)\" != \"$VOL\" ] || die \"the API folder is already on the volume\"\ncommand -v rsync >/dev/null || die \"rsync is missing: apt-get install -y rsync\"\ngrep -q \"$VOL\" /etc/fstab || die \"$VOL is not in /etc/fstab (create the volume with Automatic mounting)\"\nif git -C /srv/leap/app ls-files --error-unmatch services/api/uploads >/dev/null 2>&1; then die \"the photos are tracked by git: tell Claude\"; fi\n\nNEED=0\nfor f in $FOLDERS; do\n  [ -d \"$API_DIR/$f\" ] || die \"$API_DIR/$f not found\"\n  if mountpoint -q \"$API_DIR/$f\"; then die \"$API_DIR/$f is already a mount: already moved?\"; fi\n  NEED=$(( NEED + $(du -sk \"$API_DIR/$f\" | cut -f1) ))\ndone\nFREE=$(df --output=avail -k \"$VOL\" | tail -1)\n[ \"$FREE\" -gt $(( NEED * 2 )) ] || die \"not enough room on the volume\"\nOWNER=\"$(stat -c %U:%G \"$API_DIR/uploads\")\"\nstep \"plan\"\necho \"  copy $((NEED / 1024)) MB of photos to $VOL/leap (owner $OWNER), stop the API for the final copy, attach the folders back at the same paths,\"\necho \"  start the API and check a photo is served. The old folders stay on the main disk as <folder>.before-volume-$STAMP\"\nif [ \"$GO\" != \"--go\" ]; then echo \"== dry run only: nothing was changed. Add --go to do it.\"; exit 0; fi\n\nstep \"1/6 copy while the API runs\"\nfor f in $FOLDERS; do mkdir -p \"$VOL/leap/$f\"; rsync -aHAX \"$API_DIR/$f/\" \"$VOL/leap/$f/\"; done\nchown \"$OWNER\" \"$VOL/leap\" \"$VOL/leap/uploads\" \"$VOL/leap/private-uploads\"\n\nstep \"2/6 stop the API (a few seconds)\"\nsu - leap -c \"pm2 stop leap-api\" >/dev/null\nrestart() { su - leap -c \"pm2 start leap-api\" >/dev/null || true; }\ntrap 'echo \"something failed: starting the API again\"; restart' ERR\n\nstep \"3/6 final copy\"\nfor f in $FOLDERS; do rsync -aHAX --delete \"$API_DIR/$f/\" \"$VOL/leap/$f/\"; done\n\nstep \"4/6 attach the volume folders at the same paths\"\nfor f in $FOLDERS; do\n  mv \"$API_DIR/$f\" \"$API_DIR/$f.before-volume-$STAMP\"\n  mkdir \"$API_DIR/$f\"; chown \"$OWNER\" \"$API_DIR/$f\"\n  LINE=\"$VOL/leap/$f $API_DIR/$f none bind,nofail,x-systemd.requires-mounts-for=$VOL 0 0\"\n  grep -qF \"$API_DIR/$f none bind\" /etc/fstab || echo \"$LINE\" >> /etc/fstab\n  mount \"$API_DIR/$f\"\n  mountpoint -q \"$API_DIR/$f\" || die \"could not attach $f\"\n  A=$(find \"$API_DIR/$f.before-volume-$STAMP\" -type f | wc -l); B=$(find \"$API_DIR/$f\" -type f | wc -l)\n  [ \"$A\" = \"$B\" ] || die \"$f: $A files before, $B after\"\n  echo \"  $f: $B files, now on the volume\"\ndone\nsystemctl daemon-reload 2>/dev/null || true\n\nstep \"5/6 start the API\"\ntrap - ERR\nrestart\nsleep 4\n\nstep \"6/6 check\"\nSAMPLE=\"$(cd \"$API_DIR/uploads\" && find . -maxdepth 1 -type f \\( -name '*.webp' -o -name '*.jpg' -o -name '*.png' \\) | head -1 | sed 's|^\\./||')\"\nif [ -n \"$SAMPLE\" ]; then\n  CODE=\"$(curl -s -o /dev/null -w '%{http_code}' \"http://127.0.0.1:4000/uploads/$SAMPLE\")\"\n  [ \"$CODE\" = 200 ] && echo \"  OK a photo is served from the volume\" || echo \"  CHECK the test photo answered $CODE\"\nfi\ncurl -s -m 5 http://127.0.0.1:4000/health >/dev/null && echo \"  OK the API answers\" || echo \"  CHECK the API does not answer yet: pm2 logs leap-api\"\ndf -h \"$VOL\" | tail -1 | awk '{print \"  volume: \"$3\" used, \"$4\" free\"}'\necho \"== done. Check the shop and the portals show photos, then delete the old copies:\"\nfor f in $FOLDERS; do echo \"   rm -rf $API_DIR/$f.before-volume-$STAMP\"; done\n"}], "replaced": [], "anchored": []};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-photos-volume`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy, and run the script on the server.");
