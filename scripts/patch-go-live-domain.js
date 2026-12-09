#!/usr/bin/env node
/* patch-go-live-domain: gap 7, the final address. Nothing changes on the live site until you run the launch-day script on the server.
 *   1. deploy/go-live-domain.py (run as root on launch day): turns on leapautoparts.com in Caddy without the password, sends www. and
 *      beta. to it page for page, sets STOREFRONT_URL / CORS_ORIGINS / STOREFRONT_HOST in /etc/leap/api.env. Dry run first, caddy validate,
 *      copies of the old files, --undo.
 *   2. deploy/odoo-redirects.caddy: old Odoo shop links (/shop/..., /byd-models, /contactus, /my...) go to the matching new pages.
 *   3. deploy/deploy.sh: the storefront build reads STOREFRONT_HOST from api.env (empty until launch day = still beta).
 *   node scripts/patch-go-live-domain.js            dry run
 *   node scripts/patch-go-live-domain.js --write    applies it
 */
const DATA = {"created": [{"file": "deploy/go-live-domain.py", "what": "launch day: move the storefront to leapautoparts.com", "text": "#!/usr/bin/env python3\n# patch-go-live-domain: LAUNCH DAY ONLY. Moves the new storefront from beta.leapautoparts.com to leapautoparts.com.\n#   - Caddy: turns on leapautoparts.com (no password, old Odoo links redirected), sends www. and beta. to it, page for page.\n#   - /etc/leap/api.env: STOREFRONT_URL=https://leapautoparts.com, adds it to CORS_ORIGINS, STOREFRONT_HOST=leapautoparts.com\n#     (deploy.sh reads STOREFRONT_HOST, so the next deploy builds the storefront with the final address).\n# Run as root:  python3 /srv/leap/app/deploy/go-live-domain.py          (shows what it would change, changes nothing)\n#               python3 /srv/leap/app/deploy/go-live-domain.py --write  (changes it, checks Caddy with caddy validate, reloads)\n# Then deploy (rebuilds the storefront), and in Cloudflare point leapautoparts.com and www to this server.\n# Copies of the old files are kept (*.before-go-live). If the Caddy check fails, nothing is changed.\n# Undo:  python3 /srv/leap/app/deploy/go-live-domain.py --undo   (puts both files back and reloads Caddy; then deploy again)\n# It never prints the password lines of the Caddyfile or any value of api.env other than the three it sets.\nimport os, re, shutil, subprocess, sys\n\nCADDY = os.environ.get('CADDYFILE', '/etc/caddy/Caddyfile')\nENV = os.environ.get('LEAP_API_ENV', '/etc/leap/api.env')\nHERE = os.path.dirname(os.path.abspath(__file__))\nREDIRECTS_SRC = os.path.join(HERE, 'odoo-redirects.caddy')\nREDIRECTS = os.path.join(os.path.dirname(CADDY), 'odoo-redirects.caddy')\nAPEX = os.environ.get('LEAP_DOMAIN', 'leapautoparts.com')\nBETA = 'beta.' + APEX\nURL = 'https://' + APEX\nwrite = '--write' in sys.argv\nundo = '--undo' in sys.argv\nproblems = []\n\ndef stop(msg, code=1):\n    print(msg)\n    sys.exit(code)\n\ndef read(p):\n    try:\n        return open(p, encoding='utf-8').read()\n    except OSError as e:\n        stop(f'Cannot read {p}: {e}. Run this as root.')\n\ndef save(p, text):\n    # same owner and permissions as before; written to a temp file first, then moved into place\n    st = os.stat(p)\n    tmp = p + '.go-live-tmp'\n    with open(tmp, 'w', encoding='utf-8') as f:\n        f.write(text)\n    os.chmod(tmp, st.st_mode & 0o7777)\n    os.chown(tmp, st.st_uid, st.st_gid)\n    os.replace(tmp, p)\n\ndef reload_caddy():\n    r = subprocess.run(['systemctl', 'reload', 'caddy'], capture_output=True, text=True)\n    if r.returncode != 0:\n        stop('Caddy did not reload: ' + (r.stderr or r.stdout).strip()[-400:])\n    print('Caddy reloaded.')\n\nif os.geteuid() != 0:\n    stop('Run this as root (ssh root@...).')\n\nif undo:\n    done = False\n    for p in (CADDY, ENV):\n        b = p + '.before-go-live'\n        if os.path.exists(b):\n            st = os.stat(p) if os.path.exists(p) else None\n            shutil.copy2(b, p)\n            if st:\n                os.chown(p, st.st_uid, st.st_gid)\n            print(f'put back   {p}')\n            done = True\n    if not done:\n        stop('Nothing to undo (no *.before-go-live copies found).', 0)\n    reload_caddy()\n    print('Now deploy again so the storefront is rebuilt with the beta address.')\n    sys.exit(0)\n\n# ---------- Caddy ----------\ncaddy = read(CADDY)\nlines = caddy.split('\\n')\n\ndef is_site_line(l, host):\n    if l.lstrip().startswith('#') or not l.rstrip().endswith('{'):\n        return False\n    hosts = [h.strip() for h in l.rstrip()[:-1].split(',')]\n    return host in hosts\n\ndef block_end(start):\n    depth = 0\n    for i in range(start, len(lines)):\n        s = re.sub(r'#.*$', '', lines[i])\n        depth += s.count('{') - s.count('}')\n        if depth == 0:\n            return i\n    return None\n\ncaddy_changes = []\napex_on = any(is_site_line(l, APEX) for l in lines)\nif apex_on:\n    print(f'already   Caddy: {APEX} is already turned on.')\nelse:\n    new_blocks = [\n        f'# patch-go-live-domain: the storefront on the final address (no password); old Odoo links are redirected',\n        f'{APEX} {{',\n        '\\timport security',\n        f'\\timport {REDIRECTS}',\n        '\\treverse_proxy localhost:3000',\n        '}',\n        f'www.{APEX} {{',\n        '\\timport security',\n        f'\\tredir {URL}{{uri}} permanent',\n        '}',\n    ]\n    # the commented \"PHASE 7 ONLY\" example at the bottom is replaced by the real blocks\n    p7 = next((i for i, l in enumerate(lines) if l.lstrip().startswith('#') and 'PHASE 7' in l), None)\n    if p7 is not None:\n        j = p7 + 1\n        while j < len(lines) and lines[j].lstrip().startswith('#'):\n            j += 1\n        lines[p7:j] = new_blocks\n    else:\n        lines += [''] + new_blocks\n    caddy_changes.append(f'turn on {APEX} (storefront, Odoo redirects) and send www.{APEX} to it')\n\nb = next((i for i, l in enumerate(lines) if is_site_line(l, BETA)), None)\nif b is None:\n    problems.append(f'No site block for {BETA} found in {CADDY}.')\nelse:\n    e = block_end(b)\n    if e is None:\n        problems.append(f'Could not find the end of the {BETA} block.')\n    else:\n        body = lines[b + 1:e]\n        redir_line = f'\\tredir {URL}{{uri}} permanent'\n        if any(l.strip() == redir_line.strip() for l in body):\n            print(f'already   Caddy: {BETA} already sends visitors to {APEX}.')\n        else:\n            lines[b + 1:e] = [\n                f'\\t# patch-go-live-domain: the beta address now sends every page to the final address (old copy: Caddyfile.before-go-live)',\n                '\\timport security',\n                redir_line,\n            ]\n            caddy_changes.append(f'send every page of {BETA} to the same page on {APEX} (the beta password goes with it)')\n\nnew_caddy = '\\n'.join(lines)\n\nredirects_text = read(REDIRECTS_SRC)\nredirects_old = open(REDIRECTS, encoding='utf-8').read() if os.path.exists(REDIRECTS) else None\nif redirects_old == redirects_text:\n    print(f'already   {REDIRECTS} is up to date.')\nelse:\n    caddy_changes.append(f'{\"update\" if redirects_old is not None else \"create\"} {REDIRECTS} (old Odoo links)')\n\n# ---------- api.env ----------\nenv = read(ENV)\nenv_lines = env.split('\\n')\n\ndef get(key):\n    v = None\n    for l in env_lines:\n        m = re.match(rf'^\\s*{key}=(.*)$', l)\n        if m:\n            v = m.group(1).strip().strip('\"').strip(\"'\")\n    return v\n\ndef put(key, value):\n    for i, l in enumerate(env_lines):\n        if re.match(rf'^\\s*{key}=', l):\n            env_lines[i] = f'{key}={value}'\n            return\n    while env_lines and env_lines[-1] == '':\n        env_lines.pop()\n    env_lines.append(f'{key}={value}')\n    env_lines.append('')\n\nenv_changes = []\nif get('STOREFRONT_URL') != URL:\n    put('STOREFRONT_URL', URL)\n    env_changes.append(f'STOREFRONT_URL={URL}  (links in emails, quotations and payments)')\ncors = [c.strip().rstrip('/') for c in (get('CORS_ORIGINS') or '').split(',') if c.strip()]\nif cors and URL not in cors:\n    put('CORS_ORIGINS', ','.join([URL] + cors))\n    env_changes.append(f'CORS_ORIGINS: {URL} added (the others stay)')\nif get('STOREFRONT_HOST') != APEX:\n    put('STOREFRONT_HOST', APEX)\n    env_changes.append(f'STOREFRONT_HOST={APEX}  (the next deploy builds the storefront with this address)')\nnew_env = '\\n'.join(env_lines)\n\n# ---------- report / write ----------\nfor c in caddy_changes:\n    print(f'change    Caddy: {c}')\nfor c in env_changes:\n    print(f'change    {ENV}: {c}')\nif problems:\n    for p in problems:\n        print(f'PROBLEM   {p}')\n    stop('\\nNothing was changed, because of the problem(s) above. Send me this output.')\nif not caddy_changes and not env_changes:\n    stop('\\nEverything is already done. Nothing to change.', 0)\nif not write:\n    stop('\\nDry run only. Add --write to apply.', 0)\n\n# check the new Caddy setup before touching anything\ncaddy_dir = os.path.dirname(CADDY)\ntest_redirects = REDIRECTS + '.go-live-test'\ntest_caddy = CADDY + '.go-live-test'\nopen(test_redirects, 'w', encoding='utf-8').write(redirects_text)\nopen(test_caddy, 'w', encoding='utf-8').write(new_caddy.replace(f'import {REDIRECTS}', f'import {test_redirects}'))\nr = subprocess.run(['caddy', 'validate', '--config', test_caddy, '--adapter', 'caddyfile'], capture_output=True, text=True)\nos.remove(test_caddy); os.remove(test_redirects)\nif r.returncode != 0:\n    msg = '\\n'.join(l for l in (r.stderr + r.stdout).splitlines() if 'basic' not in l.lower())[-1500:]\n    stop('The Caddy check failed, so nothing was changed:\\n' + msg)\nprint('Caddy check: valid.')\n\nif caddy_changes:\n    if not os.path.exists(CADDY + '.before-go-live'):\n        shutil.copy2(CADDY, CADDY + '.before-go-live')\n    if redirects_old != redirects_text:\n        open(REDIRECTS, 'w', encoding='utf-8').write(redirects_text)\n        os.chmod(REDIRECTS, 0o644)\n    if new_caddy != caddy:\n        save(CADDY, new_caddy)\nif env_changes:\n    if not os.path.exists(ENV + '.before-go-live'):\n        shutil.copy2(ENV, ENV + '.before-go-live')\n    save(ENV, new_env)\n    print(f'{ENV} saved (old copy: api.env.before-go-live).')\nif caddy_changes:\n    reload_caddy()\nprint('\\nDone. Next: deploy (rebuilds the storefront and restarts the API with the new settings),')\nprint(f'then in Cloudflare point {APEX} and www to this server.')\n"}, {"file": "deploy/odoo-redirects.caddy", "what": "old Odoo shop links go to the new pages", "text": "# patch-go-live-domain: old Odoo shop links -> the new storefront (imported by the leapautoparts.com block in /etc/caddy/Caddyfile).\n# deploy/go-live-domain.py copies this file to /etc/caddy/odoo-redirects.caddy. Only Odoo-only paths are listed, so no page of the\n# new site is ever redirected. Pages that kept their Odoo name (/about-us, /contact, /privecy-policy, /refund-policy...) need nothing.\nroute {\n\t# Odoo's Arabic pages (/ar/... or /ar_001/...) go to the Arabic version of the new site\n\t@odoo_ar001 path_regexp odoo_ar001 ^/ar_[A-Z0-9]+(/.*)?$\n\tredir @odoo_ar001 /ar{re.odoo_ar001.1} permanent\n\n\t# shop: cart, checkout, wishlist, then products and categories (no id matches between Odoo and LEAP, so they open the search)\n\t@odoo_cart path_regexp odoo_cart ^(/ar)?/shop/(cart|checkout|payment|address|confirmation)(/.*)?$\n\tredir @odoo_cart {re.odoo_cart.1}/cart permanent\n\t@odoo_wish path_regexp odoo_wish ^(/ar)?/shop/wishlist/?$\n\tredir @odoo_wish {re.odoo_wish.1}/wishlist permanent\n\t@odoo_shop path_regexp odoo_shop ^(/ar)?/shop(/.*)?$\n\tredir @odoo_shop {re.odoo_shop.1}/search permanent\n\n\t# brand pages such as /byd-models: the search for that brand\n\t@odoo_models path_regexp odoo_models ^(/ar)?/([a-z0-9]+)-models/?$\n\tredir @odoo_models {re.odoo_models.1}/search?q={re.odoo_models.2} permanent\n\n\t# Odoo's own pages and its customer portal\n\t@odoo_login path /web/login /web/signup /web/reset_password\n\tredir @odoo_login /login permanent\n\t@odoo_contact path_regexp odoo_contact ^(/ar)?/contactus(-thank-you)?/?$\n\tredir @odoo_contact {re.odoo_contact.1}/contact permanent\n\t@odoo_about path_regexp odoo_about ^(/ar)?/aboutus/?$\n\tredir @odoo_about {re.odoo_about.1}/about-us permanent\n\t@odoo_portal path_regexp odoo_portal ^(/ar)?/my(/.*)?$\n\tredir @odoo_portal {re.odoo_portal.1}/account permanent\n\t@odoo_misc path /web /web/* /odoo /odoo/* /website/* /blog /blog/* /event /event/* /slides /slides/* /forum /forum/* /page/* /helpdesk /helpdesk/*\n\tredir @odoo_misc / permanent\n}\n"}], "replaced": [], "anchored": [{"file": "deploy/deploy.sh", "what": "the storefront build uses STOREFRONT_HOST from /etc/leap/api.env (set on launch day)", "done": "patch-go-live-domain", "pairs": [["echo \"== storefront\"\n", "echo \"== storefront\"\n# patch-go-live-domain: on launch day deploy/go-live-domain.py sets STOREFRONT_HOST=leapautoparts.com in /etc/leap/api.env; the build uses it\nif [ -z \"${STOREFRONT_HOST:-}\" ] && [ -r /etc/leap/api.env ]; then\n  STOREFRONT_HOST=\"$(sed -n 's/^STOREFRONT_HOST=//p' /etc/leap/api.env | tail -1 | tr -d '\\r\" ')\"\nfi\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-go-live-domain`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy. The live site does not change until launch day.");
