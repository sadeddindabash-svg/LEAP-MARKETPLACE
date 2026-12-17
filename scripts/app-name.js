#!/usr/bin/env node
/* patch-app-name: the name under the app icon becomes "Leap Auto Parts" (was leap_mobile).
 *   Android: android:label of <application> in apps/mobile/android/app/src/main/AndroidManifest.xml
 *   iOS:     CFBundleDisplayName (and CFBundleName) in apps/mobile/ios/Runner/Info.plist, when that folder exists
 *   Run from D:\LEAP-MARKETPLACE:  node scripts/app-name.js          (dry run)
 *                                   node scripts/app-name.js --write  (applies it)
 */
const fs = require('fs'); const path = require('path');
const NAME = 'Leap Auto Parts';
const write = process.argv.includes('--write');
const root = process.cwd();
if (!fs.existsSync(path.join(root, 'apps', 'mobile', 'pubspec.yaml'))) { console.error('Run this from D:\\LEAP-MARKETPLACE'); process.exit(1); }
let changed = 0; let problems = 0;
function edit(rel, fn) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) { console.log(`skip      ${rel} (not there)`); return; }
  const before = fs.readFileSync(file, 'utf8'); const after = fn(before);
  if (after === null) { console.log(`PROBLEM   ${rel}: could not find where the name is`); problems += 1; return; }
  if (after === before) { console.log(`already   ${rel}`); return; }
  console.log(`change    ${rel}`); changed += 1;
  if (write) fs.writeFileSync(file, after);
}
edit('apps/mobile/android/app/src/main/AndroidManifest.xml', (s) => {
  const m = /<application\b[^>]*>/.exec(s); if (!m) return null;
  const tag = m[0];
  const next = /android:label\s*=\s*"[^"]*"/.test(tag) ? tag.replace(/android:label\s*=\s*"[^"]*"/, `android:label="${NAME}"`) : tag.replace('<application', `<application android:label="${NAME}"`);
  return s.replace(tag, next);
});
edit('apps/mobile/ios/Runner/Info.plist', (s) => {
  let out = s; let found = false;
  for (const key of ['CFBundleDisplayName', 'CFBundleName']) {
    const re = new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`);
    if (re.test(out)) { out = out.replace(re, `$1${NAME}$2`); found = true; }
  }
  if (!found) { const i = out.lastIndexOf('</dict>'); if (i < 0) return null; out = `${out.slice(0, i)}\t<key>CFBundleDisplayName</key>\n\t<string>${NAME}</string>\n${out.slice(i)}`; }
  return out;
});
if (problems) { console.log('Nothing was written: tell Claude what PROBLEM says.'); process.exit(1); }
console.log(write ? (changed ? `Done: the app is called "${NAME}". Build the app again.` : 'Nothing to change.') : 'Dry run. Add --write to apply.');
