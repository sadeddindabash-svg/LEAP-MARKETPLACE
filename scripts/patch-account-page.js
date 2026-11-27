#!/usr/bin/env node
/**
 * Storefront: "Account" opens the My account page on every device (confirmed with the person via a mockup).
 *  - Header (computer, iPad): no dropdown; the account menu stays beside the account pages on a computer.
 *  - Phone: "Account" in the bottom bar opens the page (no side menu).
 *  - My account on an iPad or a phone: the whole account menu as tiles, 4 per row (unread notifications in red).
 *  Signed out, "Account" still goes to Sign in. No API change.
 *   node scripts/patch-account-page.js            dry run
 *   node scripts/patch-account-page.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/web-storefront/components/AccountTiles.tsx", "what": "New: the account menu as tiles (iPad, phone)", "text": "\"use client\";\n\nimport { usePathname } from \"next/navigation\";\nimport Link from \"@/components/LocLink\";\nimport { useT } from \"./LangProvider\";\nimport { splitLang } from \"@/lib/i18n\";\nimport { ACCOUNT_MENU_ITEMS, AccountMenuIcon, useAccountUnread } from \"./AccountShell\";\n\n/**\n * patch-account-page (confirmed with the person via a mockup): \"Account\" opens the My account page on every device, nothing drops down or slides in.\n * On an iPad or a phone (where the menu is not beside the page) the page shows the whole account menu as tiles, 4 per row, like the app:\n * the same pages as the menu, each with its icon, the number of unread notifications in red. A computer has the menu beside the page, so no tiles there.\n */\nexport default function AccountTiles() {\n  const t = useT();\n  const here = splitLang(usePathname() || \"/\").path;\n  const unread = useAccountUnread(true, here);\n  const items = ACCOUNT_MENU_ITEMS.filter(([href]) => href !== \"/account\");\n  return (\n    <nav aria-label={t(\"account_sidebar\")} data-testid=\"account-tiles\" className=\"rounded-[14px] border border-line bg-white px-2 py-3 lg:hidden\">\n      <ul className=\"grid grid-cols-4 gap-x-1 gap-y-3\">\n        {items.map(([href, key]) => (\n          <li key={href} className=\"min-w-0\">\n            <Link href={href} className=\"flex flex-col items-center gap-1.5 rounded-[10px] px-0.5 py-1 text-center hover:bg-chalk\">\n              <span className=\"relative grid size-11 place-items-center rounded-xl border border-[#f2d48a] bg-[#fdf3d8] text-[#b07d0c] max-md:size-10\">\n                <AccountMenuIcon href={href} size={20} />\n                {href === \"/notifications\" && unread > 0 && (\n                  <span aria-hidden=\"true\" className=\"absolute -end-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#d93025] px-1 text-[10.5px] font-extrabold text-white ring-2 ring-white\">{unread > 99 ? \"99+\" : unread}</span>\n                )}\n              </span>\n              <span className=\"line-clamp-2 w-full text-[12px] font-semibold leading-tight text-ink [overflow-wrap:anywhere] max-md:text-[11px]\">{t(key)}</span>\n            </Link>\n          </li>\n        ))}\n      </ul>\n    </nav>\n  );\n}\n"}], "replaced": [{"file": "apps/web-storefront/components/AccountMenu.tsx", "what": "Header: \"Account\" opens the My account page (no dropdown)", "done": "export default function AccountMenu() {\n  const { user, isLoading } = useAuth();\n  const t = useT();\n  if (isLoading) return <span className=\"min-h-11 min-w-16\" aria-hidden=\"true\" />;\n  if (!user) {\n    return <Link href=\"/login\" className={trigger}>{userIcon}<span>{t(\"sign_in\")}</span></Link>;\n  }\n  return <Link href=\"/account\" data-testid=\"header-account\"", "from": ["\"use client\";\n\nimport Link from \"@/components/LocLink\";\nimport { useAuth } from \"@/components/AuthProvider\";\nimport NavDropdown from \"@/components/NavDropdown\";\nimport { useT } from \"@/components/LangProvider\";\nimport AccountMenuList from \"./AccountMenuList\";\n\nconst userIcon = (\n  <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"1.8\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><circle cx=\"12\" cy=\"8\" r=\"4\" /><path d=\"M4 21c1-4 4-6 8-6s7 2 8 6\" /></svg>\n);\nconst trigger = \"flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10 group-data-[open=true]:bg-white/10\";\n\n/** Sign in when signed out; when signed in, \"Account\" drops down the account menu: the same list as beside the account pages (AccountMenuList), then Sign out. */\nexport default function AccountMenu() {\n  const { user, isLoading } = useAuth();\n  const t = useT();\n  if (isLoading) return <span className=\"min-h-11 min-w-16\" aria-hidden=\"true\" />;\n  if (!user) {\n    return <Link href=\"/login\" className={trigger}>{userIcon}<span>{t(\"sign_in\")}</span></Link>;\n  }\n  return (\n    <NavDropdown label={t(\"account_menu\")} trigger={<>{userIcon}<span>{t(\"account\")}</span></>} triggerClassName={trigger}\n      panelClassName=\"absolute end-0 top-full z-30 mt-1.5 max-h-[calc(100vh-6rem)] w-[290px] overflow-y-auto rounded-[14px] border border-line bg-white p-2 text-ink shadow-[0_18px_40px_rgba(7,32,47,0.25)]\">\n      <AccountMenuList />\n    </NavDropdown>\n  );\n}\n"], "text": "\"use client\";\n\nimport Link from \"@/components/LocLink\";\nimport { useAuth } from \"@/components/AuthProvider\";\nimport { useT } from \"@/components/LangProvider\";\n\nconst userIcon = (\n  <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"1.8\" strokeLinecap=\"round\" strokeLinejoin=\"round\"><circle cx=\"12\" cy=\"8\" r=\"4\" /><path d=\"M4 21c1-4 4-6 8-6s7 2 8 6\" /></svg>\n);\nconst trigger = \"flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-white hover:bg-white/10\";\n\n/** Sign in when signed out; when signed in, \"Account\" opens the My account page (patch-account-page: nothing drops down; the menu is beside the page on a computer, as tiles on it on an iPad or a phone). */\nexport default function AccountMenu() {\n  const { user, isLoading } = useAuth();\n  const t = useT();\n  if (isLoading) return <span className=\"min-h-11 min-w-16\" aria-hidden=\"true\" />;\n  if (!user) {\n    return <Link href=\"/login\" className={trigger}>{userIcon}<span>{t(\"sign_in\")}</span></Link>;\n  }\n  return <Link href=\"/account\" data-testid=\"header-account\" className={trigger}>{userIcon}<span>{t(\"account\")}</span></Link>;\n}\n"}], "anchored": [{"file": "apps/web-storefront/components/MobileTabBar.tsx", "what": "Phone: \"Account\" in the bottom bar opens the My account page (no side menu)", "done": "          <Link href=\"/account\" data-testid=\"tab-account\" data-patch=\"account-page\" aria-current={is(\"/account\") ? \"page\" : undefined} onClick={() => { setOpen(false); setAcct(false); }} className={`${tab} ${color(active === 4)}`}>{lift(active === 4, ICONS.account)}<span>{t(\"account\")}</span></Link>", "pairs": [["          <button type=\"button\" aria-expanded={acct} aria-controls=\"mobile-account-menu\" data-testid=\"tab-account\" onClick={() => { setOpen(false); setAcct(!acct); }} className={`${tab} ${color(active === 4)}`}>{lift(active === 4, ICONS.account)}<span>{t(\"account\")}</span></button>", "          <Link href=\"/account\" data-testid=\"tab-account\" data-patch=\"account-page\" aria-current={is(\"/account\") ? \"page\" : undefined} onClick={() => { setOpen(false); setAcct(false); }} className={`${tab} ${color(active === 4)}`}>{lift(active === 4, ICONS.account)}<span>{t(\"account\")}</span></Link>", false]]}, {"file": "apps/web-storefront/app/account/page.tsx", "what": "My account (iPad, phone): the whole account menu as tiles, 4 per row; (…)", "done": "import AccountTiles from \"@/components/AccountTiles\";      // patch-account-page", "pairs": [["import LoyaltyCard from \"@/components/LoyaltyCard\";\n", "import LoyaltyCard from \"@/components/LoyaltyCard\";\nimport AccountTiles from \"@/components/AccountTiles\";      // patch-account-page\n", false], ["      <LoyaltyCard />\n\n", "      <LoyaltyCard />\n\n      <AccountTiles />\n\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-account-page`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Reload the storefront (the dev server picks the change up by itself).");
