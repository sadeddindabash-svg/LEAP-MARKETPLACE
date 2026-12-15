#!/usr/bin/env node
// patch-mobile-app-lock-pin
// Fix: "Couldn't verify your identity. App lock was not enabled."
// The buyer app's MainActivity extends FlutterActivity, but local_auth needs
// FlutterFragmentActivity to show the fingerprint / screen PIN prompt. Without it
// authenticate() fails at once, so app lock can never be turned on.
// Changes only apps/mobile/android/app/src/main/**/MainActivity.kt or .java.
// Usage: node scripts/patch-mobile-app-lock-pin.js          (dry run)
//        node scripts/patch-mobile-app-lock-pin.js --write
const fs = require('fs');
const path = require('path');
const write = process.argv.includes('--write');
const root = path.join(process.cwd(), 'apps', 'mobile', 'android', 'app', 'src', 'main');
if (!fs.existsSync(root)) { console.error('REFUSED: ' + root + ' not found. Run from D:\\LEAP-MARKETPLACE'); process.exit(1); }
const found = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/^MainActivity\.(kt|java)$/.test(e.name)) found.push(p);
  }
})(root);
if (found.length !== 1) { console.error('REFUSED: expected 1 MainActivity, found ' + found.length + ': ' + found.join(', ')); process.exit(1); }
const file = found[0];
const src = fs.readFileSync(file, 'utf8');
if (src.includes('FlutterFragmentActivity')) { console.log('already: ' + file); process.exit(0); }
if (!/io\.flutter\.embedding\.android\.FlutterActivity\b/.test(src) || !/\bFlutterActivity\b/.test(src)) {
  console.error('REFUSED: ' + file + ' does not use FlutterActivity as expected'); process.exit(1);
}
const out = src.replace(/\bFlutterActivity\b/g, 'FlutterFragmentActivity');
if (!write) { console.log('would change: ' + file + '\n' + out); process.exit(0); }
fs.writeFileSync(file, out);
console.log('changed: ' + file);
