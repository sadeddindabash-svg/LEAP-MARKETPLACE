#!/usr/bin/env node
/* patch-category-white-squares: supplier portal, Overview (and Opportunities): "Your main categories" are WHITE squares with sharp corners
 *   (no colours, no rounded corners), the photo at 92% inside, with the same soft shadow as the brand logos beside them.
 *   A category without a photo: its first two letters on white. Works on top of patch-category-colour-circles or -squares.
 *   node scripts/patch-category-white-squares.js            dry run
 *   node scripts/patch-category-white-squares.js --write    applies it
 */
const fs = require('fs');
const path = require('path');
const M = 'patch-category-white-squares';
const WRITE = process.argv.includes('--write');
const ROOT = path.resolve(__dirname, '..');
const OPP = 'apps/supplier-portal/src/OpportunitiesPage.jsx';
const RESP = 'apps/supplier-portal/src/responsive.js';

const results = [];
let failed = false;
function load(rel) {
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return { rel, crlf: raw.includes('\r\n'), text: raw.replace(/\r\n/g, '\n') };
}
function refuse(rel, why) { failed = true; results.push(`REFUSED   ${rel}: ${why}, so nothing was changed. Send this file.`); }

// ---- OpportunitiesPage.jsx
const opp = load(OPP);
if (opp.text.includes(M)) results.push(`already   ${OPP}`);
else {
  let t = opp.text;
  const constRe = /const CAT_(CIRCLE|SQUARE) = \{[^\n]*\};\n/;
  const colourRe = /const CAT_COLOURS = \[[^\n]*\];\nfunction categoryColour\(id\) \{\n[\s\S]*?\n\}\n/;
  const commentRe = /\/\/ patch-category-colour-(circles|squares): [^\n]*\n\/\/ [^\n]*\n/;
  const m = t.match(constRe);
  if (!m || !colourRe.test(t) || !commentRe.test(t) || (t.match(/background: categoryColour\(c\.id\)/g) || []).length !== 2) {
    refuse(OPP, 'the colour squares (or circles) part was not found');
  } else {
    const name = `CAT_${m[1]}`;
    t = t.replace(commentRe, `// ${M}: each category is a WHITE square with sharp corners (like the brand logos beside it, but not rounded);\n// the photo at 92% inside. No photo = the first two letters on white.\n`);
    t = t.replace(colourRe, '');
    t = t.replace(constRe, 'const CAT_TILE = { display: "inline-grid", placeItems: "center", width: 44, height: 44, borderRadius: 0, overflow: "hidden", flex: "none", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" };\n');
    t = t.split(`...${name}, background: categoryColour(c.id)`).join('...CAT_TILE');
    t = t.replace(/, mixBlendMode: "multiply"/, '');
    if (/categoryColour|CAT_CIRCLE|CAT_SQUARE|CAT_COLOURS|mixBlendMode/.test(t)) refuse(OPP, 'an old colour part was left over');
    else { opp.out = t; results.push(`change    ${OPP}: the main categories are white squares with sharp corners`); }
  }
}

// ---- responsive.js
const resp = load(RESP);
if (resp.text.includes(M)) results.push(`already   ${RESP}`);
else {
  let t = resp.text;
  const tileRe = /\$\{P\} \[data-opp-tiles\] > \[data-cat-tile\] \{ border-radius: (50%|0) !important; \}[^\n]*\n/;
  const padRe = /\/\* patch-category-colour-(circles|squares): room for the white [^\n]*\*\/\n/;
  if (!tileRe.test(t) || !padRe.test(t)) refuse(RESP, 'the main categories line was not found');
  else {
    t = t.replace(tileRe, `\${P} [data-opp-tiles] > [data-cat-tile] { border-radius: 0 !important; }      /* ${M}: white squares with sharp corners */\n`);
    t = t.replace(padRe, `/* ${M}: room for the shadow of the squares, so the first one is not cut off */\n`);
    resp.out = t;
    results.push(`change    ${RESP}: sharp corners on a phone too`);
  }
}

console.log(results.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const f of [opp, resp]) {
  if (f.out == null) continue;
  if (WRITE) fs.writeFileSync(path.join(ROOT, f.rel), f.crlf ? f.out.replace(/\n/g, '\r\n') : f.out);
}
console.log(WRITE ? '\nDone. Then build the supplier portal, push and deploy.' : '\nDry run: nothing written. Add --write to apply.');
